package io.github.noormdgolam.muktakash;

import android.graphics.Color;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Paints the strips behind the status bar and the navigation bar, so the sky does not end under a white line. */
@CapacitorPlugin(name = "Frame")
public class FramePlugin extends Plugin {

    @PluginMethod
    public void paint(PluginCall call) {
        String color = call.getString("color", "#EAF2F2");
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().getDecorView().setBackgroundColor(Color.parseColor(color));
            call.resolve();
        });
    }
}
