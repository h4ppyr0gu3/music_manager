package app.musicmanager;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The music folder the user picked with Android's folder picker. The app keeps
 * read access to it across restarts, lists the songs (and playlist files) in it,
 * and reads byte ranges so the page can parse ID3 tags and show cover art.
 */
final class Library {
    private static final Pattern WANTED = Pattern.compile("\\.(mp3|m4a|aac|flac|ogg|opus|wav|xspf)$", Pattern.CASE_INSENSITIVE);
    private static Library instance;

    static synchronized Library get(Context c) {
        if (instance == null) instance = new Library(c.getApplicationContext());
        return instance;
    }

    static final class Entry {
        final String path;
        final Uri uri;
        final long size;
        final long modified;

        Entry(String path, Uri uri, long size, long modified) {
            this.path = path;
            this.uri = uri;
            this.size = size;
            this.modified = modified;
        }
    }

    private final Context ctx;
    private final SharedPreferences prefs;
    private final Map<String, Entry> byPath = new HashMap<>();

    private Library(Context ctx) {
        this.ctx = ctx;
        this.prefs = ctx.getSharedPreferences("library", Context.MODE_PRIVATE);
    }

    Uri tree() {
        String s = prefs.getString("tree", null);
        return s == null ? null : Uri.parse(s);
    }

    /** True while the app still holds read permission for the picked folder. */
    boolean hasFolder() {
        Uri tree = tree();
        if (tree == null) return false;
        for (UriPermission p : ctx.getContentResolver().getPersistedUriPermissions()) {
            if (p.getUri().equals(tree) && p.isReadPermission()) return true;
        }
        return false;
    }

    String folderName() {
        Uri tree = tree();
        if (tree == null) return "";
        String id = DocumentsContract.getTreeDocumentId(tree);
        String tail = id.substring(id.indexOf(':') + 1);
        if (tail.isEmpty()) return "Internal storage";
        return tail.substring(tail.lastIndexOf('/') + 1);
    }

    void setTree(Uri tree) {
        ContentResolver cr = ctx.getContentResolver();
        Uri old = tree();
        if (old != null && !old.equals(tree)) {
            try { cr.releasePersistableUriPermission(old, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            catch (SecurityException ignored) { /* already gone */ }
        }
        cr.takePersistableUriPermission(tree, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
        prefs.edit().putString("tree", tree.toString()).apply();
        synchronized (byPath) { byPath.clear(); }
    }

    /** Walks the folder (skipping hidden ones like .stversions) and returns the songs as JSON. */
    JSONArray scan() throws Exception {
        Uri tree = tree();
        if (tree == null) throw new IllegalStateException("No folder chosen");
        List<Entry> out = new ArrayList<>();
        walk(ctx.getContentResolver(), tree, DocumentsContract.getTreeDocumentId(tree), "", out);
        JSONArray arr = new JSONArray();
        synchronized (byPath) {
            byPath.clear();
            for (Entry e : out) {
                byPath.put(e.path, e);
                JSONObject o = new JSONObject();
                o.put("p", e.path);
                o.put("s", e.size);
                o.put("m", e.modified);
                o.put("u", e.uri.toString());
                arr.put(o);
            }
        }
        return arr;
    }

    private void walk(ContentResolver cr, Uri tree, String docId, String prefix, List<Entry> out) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        String[] cols = {Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
                Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED};
        try (Cursor c = cr.query(children, cols, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0);
                String name = c.getString(1);
                String mime = c.getString(2);
                if (name == null || name.startsWith(".")) continue;
                if (Document.MIME_TYPE_DIR.equals(mime)) {
                    walk(cr, tree, id, prefix + name + "/", out);
                } else if (WANTED.matcher(name).find()) {
                    out.add(new Entry(prefix + name, DocumentsContract.buildDocumentUriUsingTree(tree, id),
                            c.isNull(3) ? 0 : c.getLong(3), c.isNull(4) ? 0 : c.getLong(4)));
                }
            }
        }
    }

    Entry find(String path) {
        synchronized (byPath) { return byPath.get(path); }
    }

    /** Up to len bytes of a file starting at off: the page uses this to read tags and covers. */
    byte[] read(String path, long off, int len) throws IOException {
        Entry e = find(path);
        if (e == null) throw new IOException("Unknown file: " + path);
        len = (int) Math.max(0, Math.min(len, e.size > 0 ? e.size - off : len));
        try (ParcelFileDescriptor pfd = ctx.getContentResolver().openFileDescriptor(e.uri, "r");
             FileInputStream in = new FileInputStream(pfd.getFileDescriptor());
             FileChannel ch = in.getChannel()) {
            ByteBuffer buf = ByteBuffer.allocate(len);
            ch.position(off);
            while (buf.hasRemaining()) {
                if (ch.read(buf) < 0) break;
            }
            byte[] out = new byte[buf.position()];
            buf.flip();
            buf.get(out);
            return out;
        }
    }

    /** Embedded cover, scaled down, for the notification, lock screen and widget. */
    static Bitmap cover(Context ctx, Uri uri, int px) {
        // Our own ID3 reader first: Android's retriever gives up on some covers the page shows fine.
        byte[] pic = null;
        try { pic = id3Picture(ctx, uri); } catch (Exception ignored) { /* try Android's reader */ }
        if (pic == null) pic = retrieverPicture(ctx, uri);
        if (pic == null) return null;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(pic, 0, pic.length, o);
        int sample = 1;
        while (Math.min(o.outWidth, o.outHeight) / (sample * 2) >= px) sample *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = sample;
        return BitmapFactory.decodeByteArray(pic, 0, pic.length, o);
    }

    /** First APIC (or v2.2 PIC) frame's image bytes, the same way static/mini/local.js reads them. */
    private static byte[] id3Picture(Context ctx, Uri uri) throws IOException {
        try (java.io.InputStream raw = ctx.getContentResolver().openInputStream(uri);
             java.io.DataInputStream in = new java.io.DataInputStream(new java.io.BufferedInputStream(raw, 65536))) {
            byte[] h = new byte[10];
            in.readFully(h);
            if (h[0] != 'I' || h[1] != 'D' || h[2] != '3') return null;
            int ver = h[3];
            if (ver < 2 || ver > 4) return null;
            long end = 10 + syncsafe(h, 6);
            long off = 10;
            if ((h[5] & 0x40) != 0 && ver >= 3) {
                byte[] e = new byte[4];
                in.readFully(e);
                long extra = ver == 4 ? syncsafe(e, 0) - 4 : be32(e, 0);
                in.skipBytes((int) extra);
                off += 4 + extra;
            }
            int hdr = ver == 2 ? 6 : 10;
            byte[] fh = new byte[hdr];
            while (off + hdr <= end) {
                in.readFully(fh);
                off += hdr;
                if (fh[0] == 0) return null;
                String id = new String(fh, 0, ver == 2 ? 3 : 4, java.nio.charset.StandardCharsets.ISO_8859_1);
                long size = ver == 2 ? ((fh[3] & 0xff) << 16 | (fh[4] & 0xff) << 8 | (fh[5] & 0xff)) : ver == 4 ? syncsafe(fh, 4) : be32(fh, 4);
                if (size <= 0 || off + size > end || size > 16_000_000) return null;
                if (id.equals("APIC") || id.equals("PIC")) {
                    byte[] b = new byte[(int) size];
                    in.readFully(b);
                    int enc = b[0];
                    int i;
                    if (id.equals("PIC")) i = 5;
                    else { i = 1; while (i < b.length && b[i] != 0) i++; i += 2; } // mime, NUL, picture type
                    if (enc == 1 || enc == 2) { while (i + 1 < b.length && !(b[i] == 0 && b[i + 1] == 0)) i += 2; i += 2; }
                    else { while (i < b.length && b[i] != 0) i++; i += 1; }
                    return i < b.length ? java.util.Arrays.copyOfRange(b, i, b.length) : null;
                }
                in.skipBytes((int) size);
                off += size;
            }
            return null;
        }
    }

    private static long syncsafe(byte[] b, int i) {
        return ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);
    }

    private static long be32(byte[] b, int i) {
        return ((long) (b[i] & 0xff) << 24) | ((b[i + 1] & 0xff) << 16) | ((b[i + 2] & 0xff) << 8) | (b[i + 3] & 0xff);
    }

    private static byte[] retrieverPicture(Context ctx, Uri uri) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, uri);
            return r.getEmbeddedPicture();
        } catch (Exception e) {
            return null;
        } finally {
            try { r.release(); } catch (Exception ignored) { /* nothing to release */ }
        }
    }
}
