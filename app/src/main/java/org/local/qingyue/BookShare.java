package org.local.qingyue;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.*;
import java.util.Locale;

public class BookShare extends ContentProvider {
 public boolean onCreate(){return true;}
 static String mime(String name){
  String ext=name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
  String type=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
  return type==null?"application/octet-stream":type;
 }
 private File file(Uri uri){
  String id=uri.getLastPathSegment();
  if(id==null||!id.matches("[a-f0-9-]{36}_.+")||id.contains("/"))throw new SecurityException();
  return new File(getContext().getCacheDir(),"shares/"+id);
 }
 public String getType(Uri uri){return mime(file(uri).getName());}
 public Cursor query(Uri uri,String[] columns,String selection,String[] args,String sort){
  File f=file(uri);
  if(columns==null)columns=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor c=new MatrixCursor(columns);
  MatrixCursor.RowBuilder row=c.newRow();
  for(String col:columns){
   if(OpenableColumns.DISPLAY_NAME.equals(col))row.add(f.getName().substring(37));
   else if(OpenableColumns.SIZE.equals(col))row.add(f.length());
   else row.add(null);
  }
  return c;
 }
 public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
  if(!"r".equals(mode))throw new SecurityException();
  return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
