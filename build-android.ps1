param(
 [string]$Tools="$env:ANDROID_HOME\build-tools\35.0.0",
 [string]$AndroidJar="$env:ANDROID_HOME\platforms\android-35\android.jar",
 [string]$Target="$PSScriptRoot\dist",
 [string]$Signing="$PSScriptRoot\.signing",
 [switch]$Personal
)
$ErrorActionPreference="Stop"
function Test-ToolResult {if($LASTEXITCODE -ne 0){throw "Build Android interrotta. Codice $LASTEXITCODE"}}
$Tools=(Resolve-Path $Tools).Path
$AndroidJar=(Resolve-Path $AndroidJar).Path
$build=Join-Path $PSScriptRoot ("build\android-"+[guid]::NewGuid().ToString("N"))
$classes=Join-Path $build classes
$dex=Join-Path $build dex
$assets=Join-Path $build assets
New-Item -ItemType Directory -Force $Target,$classes,$dex,$assets,$Signing | Out-Null
$Target=(Resolve-Path $Target).Path
$Signing=(Resolve-Path $Signing).Path
if($Personal){Copy-Item "$PSScriptRoot\web\*.jpg" $assets}
$apk=Join-Path $Target "Kumo-Remote.apk"
& "$Tools\aapt2.exe" compile --dir "$PSScriptRoot\android\res" -o "$build\res.zip"
Test-ToolResult
& "$Tools\aapt2.exe" link -I $AndroidJar --manifest "$PSScriptRoot\android\AndroidManifest.xml" "$build\res.zip" -A $assets -o "$build\apk.zip"
Test-ToolResult
javac.exe -encoding UTF-8 -source 8 -target 8 -classpath $AndroidJar -d $classes "$PSScriptRoot\android\MainActivity.java" "$PSScriptRoot\android\Updates.java"
Test-ToolResult
jar.exe cf "$build\app.jar" -C $classes .
Test-ToolResult
java.exe -cp "$Tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $AndroidJar --output $dex "$build\app.jar"
Test-ToolResult
jar.exe uf "$build\apk.zip" -C $dex classes.dex
Test-ToolResult
& "$Tools\zipalign.exe" -f -p 4 "$build\apk.zip" "$build\aligned.apk"
Test-ToolResult
$store=Join-Path $Signing kumo.p12
$secret=Join-Path $Signing password.txt
if(!(Test-Path $store)){
 $env:KUMO_SIGN=[guid]::NewGuid().ToString("N")+[guid]::NewGuid().ToString("N")
 [IO.File]::WriteAllText($secret,$env:KUMO_SIGN)
 keytool.exe -genkeypair -alias kumo -storetype PKCS12 -keystore $store -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Kumo Remote" -storepass:env KUMO_SIGN -keypass:env KUMO_SIGN
 Test-ToolResult
}
$env:KUMO_SIGN=[IO.File]::ReadAllText($secret)
try{
 java.exe -jar "$Tools\lib\apksigner.jar" sign --ks $store --ks-pass env:KUMO_SIGN --ks-key-alias kumo --out $apk "$build\aligned.apk"
 Test-ToolResult
 java.exe -jar "$Tools\lib\apksigner.jar" verify --verbose $apk
 Test-ToolResult
}finally{Remove-Item Env:\KUMO_SIGN}

