package io.github.noormdgolam.muktakash;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Tells the phone that sound is playing, so it goes on when the screen is off. */
@CapacitorPlugin(name = "SoundKeeper")
public class SoundKeeperPlugin extends Plugin {

    private static SoundKeeperPlugin live;

    @Override
    public void load() {
        live = this;
    }

    @Override
    protected void handleOnDestroy() {
        getContext().stopService(new Intent(getContext(), SoundService.class));
        live = null;
    }

    @PluginMethod
    public void start(PluginCall call) {
        Intent intent = new Intent(getContext(), SoundService.class);
        intent.putExtra(SoundService.TITLE, call.getString("title", "Muktakash"));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("The sound may stop when the screen goes off.", e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), SoundService.class));
        call.resolve();
    }

    /** "Stop" was tapped in the notification. */
    static void stopTapped() {
        if (live != null) live.notifyListeners("stop", new JSObject());
    }
}
