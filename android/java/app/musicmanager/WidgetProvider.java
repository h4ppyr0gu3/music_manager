package app.musicmanager;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;

/** Home screen widget: cover, song, previous / play-pause / next. */
public class WidgetProvider extends AppWidgetProvider {

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, WidgetProvider.class));
        if (ids.length > 0) Player.get(ctx).updateWidgets(mgr, ids);
    }

    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        Player.get(ctx).updateWidgets(mgr, ids);
    }

    @Override public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle options) {
        Player.get(ctx).updateWidgets(mgr, new int[] {id});
    }
}
