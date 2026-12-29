param([string]$Serial = $env:ANDROID_SERIAL)

$ErrorActionPreference = 'Stop'
$properties = Join-Path $PSScriptRoot 'local.properties'
$sdk = if (Test-Path -LiteralPath $properties) {
  $line = Get-Content -LiteralPath $properties | Where-Object { $_ -match '^\s*sdk\.dir\s*=' } | Select-Object -First 1
  if ($line) { ($line -split '=', 2)[1].Trim() -replace '\\([:\\ ])', '$1' }
}
$adb = foreach ($dir in @($sdk, $env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)) {
  if (!$dir) { continue }
  $path = Join-Path $dir 'platform-tools\adb.exe'
  if (Test-Path -LiteralPath $path -PathType Leaf) { $path; break }
}
if (!$adb) { $adb = (Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue).Source }
if (!$adb) { throw 'ADB not found. Set ANDROID_HOME or sdk.dir in local.properties.' }
$devices = @(& $adb devices | ForEach-Object { if ($_ -match '^(\S+)\s+device$') { $Matches[1] } })
if (!$Serial -and $devices.Count -eq 1) { $Serial = $devices[0] }
if (!$Serial -or $Serial -notin $devices) {
  throw "Connect one authorized device or pass -Serial <id>. Available devices: $($devices -join ', ')"
}
$phone = $Serial
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
function Start-PhoneCommand([string]$command) {
 $p=New-Object System.Diagnostics.Process
 $p.StartInfo.FileName=$adb
 $p.StartInfo.Arguments="-s $phone $command"
 $p.StartInfo.UseShellExecute=$false
 $p.StartInfo.CreateNoWindow=$true
 $p.StartInfo.RedirectStandardOutput=$true
 [void]$p.Start()
 return $p
}
$form=New-Object Windows.Forms.Form
$form.Text="$phone  |  QingYue  |  Right click: Back"
$form.StartPosition='CenterScreen'
$h=[math]::Min(910,[Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Height-95)
$form.ClientSize=New-Object Drawing.Size([int]($h*0.45),$h)
$form.FormBorderStyle='FixedSingle'
$form.MaximizeBox=$false
$view=New-Object Windows.Forms.PictureBox
$view.Dock='Fill'
$view.SizeMode='StretchImage'
$form.Controls.Add($view)
$timer=New-Object Windows.Forms.Timer
$timer.Interval=40
$script:proc=$null
$script:down=$null
$timer.Add_Tick({
 if($script:proc){
  if(!$script:read.IsCompleted){return}
  try{
   $script:buf.Position=0
   $pic=[Drawing.Image]::FromStream($script:buf)
   $old=$view.Image
   $view.Image=New-Object Drawing.Bitmap($pic)
   $pic.Dispose()
   if($old){$old.Dispose()}
  }catch{}
  $script:buf.Dispose()
  $script:proc.Dispose()
 }
 $script:proc=Start-PhoneCommand 'exec-out screencap -p'
 $script:buf=New-Object IO.MemoryStream
 $script:read=$script:proc.StandardOutput.BaseStream.CopyToAsync($script:buf)
})
$view.Add_MouseDown({param($sender,$e) $script:down=$e.Location})
$view.Add_MouseUp({param($sender,$e)
 if(!$view.Image -or !$script:down){return}
 $sx=$view.Image.Width/$view.Width
 $sy=$view.Image.Height/$view.Height
 $x=[int]($script:down.X*$sx);$y=[int]($script:down.Y*$sy)
 $xx=[int]($e.X*$sx);$yy=[int]($e.Y*$sy)
 $cmd="tap $x $y"
 if([math]::Abs($xx-$x)+[math]::Abs($yy-$y) -gt 25){$cmd="swipe $x $y $xx $yy 320"}
 if($e.Button -eq 'Right'){$cmd='keyevent 4'}
 (Start-PhoneCommand "shell input $cmd").Dispose()
 $script:down=$null
})
$form.Add_Shown({$form.Activate();$timer.Start()})
[Windows.Forms.Application]::Run($form)
$timer.Stop()
