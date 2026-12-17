package dev.axonpack.axonpdf;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import com.facebook.proguard.annotations.DoNotStrip;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;

/**
 * Reads files bundled with the app. In a release build Metro's assets are app resources (fonts in
 * res/raw, images in res/drawable-*), named like "assets_logo". The C++ module calls read().
 * A ContentProvider only so Android hands it the Context at start. DoNotStrip keeps read() in
 * minified builds, as only C++ calls it.
 */
@DoNotStrip
public final class AxonpdfAssets extends ContentProvider {
  private static Context context;

  @Override
  public boolean onCreate() {
    context = getContext().getApplicationContext();
    return true;
  }

  /** The bytes of the resource with this name, from res/raw or res/drawable. */
  @DoNotStrip
  public static byte[] read(String name) throws IOException {
    int id = context.getResources().getIdentifier(name, "raw", context.getPackageName());
    if (id == 0) id = context.getResources().getIdentifier(name, "drawable", context.getPackageName());
    if (id == 0) throw new FileNotFoundException("No bundled asset named " + name);
    try (InputStream in = context.getResources().openRawResource(id)) {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[16384];
      for (int n; (n = in.read(buffer)) != -1; ) out.write(buffer, 0, n);
      return out.toByteArray();
    }
  }

  @Override
  public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
    return null;
  }

  @Override
  public String getType(Uri uri) {
    return null;
  }

  @Override
  public Uri insert(Uri uri, ContentValues values) {
    return null;
  }

  @Override
  public int delete(Uri uri, String selection, String[] args) {
    return 0;
  }

  @Override
  public int update(Uri uri, ContentValues values, String selection, String[] args) {
    return 0;
  }
}
