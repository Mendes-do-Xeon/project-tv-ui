$ErrorActionPreference = "Stop"
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$bt = "$sdk\build-tools\35.0.0"
$platform = "$sdk\platforms\android-34\android.jar"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$projRoot = Split-Path -Parent $root
$build = Join-Path $root "build"
if (Test-Path $build) { Remove-Item -Recurse -Force $build }
New-Item -ItemType Directory -Force -Path "$build\obj", "$build\dex", "$build\res-compiled", "$root\res\mipmap-xxxhdpi" | Out-Null

# 0. Render custom PNG launcher icon from project-tv-ui.ico (PNG-in-ICO offset 22)
$icoBytes = [System.IO.File]::ReadAllBytes((Join-Path $projRoot "project-tv-ui.ico"))
$pngBytes = $icoBytes[22..($icoBytes.Length - 1)]
[System.IO.File]::WriteAllBytes("$root\res\mipmap-xxxhdpi\ic_launcher.png", $pngBytes)

# 1. Compile resources & link manifest into base APK
& "$bt\aapt2.exe" compile --dir "$root\res" -o "$build\res-compiled\res.zip"
& "$bt\aapt2.exe" link -o "$build\unsigned.apk" --manifest "$root\AndroidManifest.xml" -I $platform "$build\res-compiled\res.zip" --java "$build\gen"

# 2. Compile Java sources
$javaFiles = Get-ChildItem -Recurse -Filter "*.java" "$root\src" | ForEach-Object { $_.FullName }
& javac --release 11 -classpath $platform -d "$build\obj" $javaFiles

# 3. Convert classes to DEX
$classFiles = Get-ChildItem -Recurse -Filter "*.class" "$build\obj" | ForEach-Object { $_.FullName }
& "$bt\d8.bat" --lib $platform --output "$build\dex" $classFiles

# 4. Add classes.dex into APK
Push-Location "$build\dex"
& jar uf "$build\unsigned.apk" classes.dex
Pop-Location

# 5. Zipalign
& "$bt\zipalign.exe" -f 4 "$build\unsigned.apk" "$build\aligned.apk"

# 6. Sign APK
$ks = Join-Path $root "debug.keystore"
if (-not (Test-Path $ks)) {
    & keytool -genkeypair -v -keystore $ks -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Project TV UI,O=Local,C=BR"
}
$outApk = Join-Path $root "tvbox-remote.apk"
& "$bt\apksigner.bat" sign --ks $ks --ks-pass pass:android --key-pass pass:android --out $outApk "$build\aligned.apk"
Write-Output "APK_V2_OK: $outApk"
