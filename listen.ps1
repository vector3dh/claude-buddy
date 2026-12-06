# Offline speech-to-text with Windows' built-in recognizer (System.Speech).
#   listen.ps1 -List            -> JSON list of installed recognizers
#   listen.ps1 -Culture fr-FR   -> listens once on the default microphone, prints JSON { text } or { error }
param([string]$Culture = '', [switch]$List)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try {
  Add-Type -AssemblyName System.Speech
  $recs = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
  if ($List) {
    $items = @($recs | ForEach-Object { @{ culture = $_.Culture.Name; name = $_.Culture.DisplayName } })
    ConvertTo-Json -InputObject $items -Compress
    exit
  }
  $info = $recs | Where-Object { $_.Culture.Name -eq $Culture } | Select-Object -First 1
  if (-not $info) { $info = $recs | Select-Object -First 1 }
  if (-not $info) { '{"error":"No speech recognizer is installed in Windows."}'; exit }
  $r = New-Object System.Speech.Recognition.SpeechRecognitionEngine($info)
  $r.SetInputToDefaultAudioDevice()
  $r.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $r.InitialSilenceTimeout = [TimeSpan]::FromSeconds(7)
  $r.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.2)
  [Console]::Out.WriteLine('{"status":"listening"}')
  $res = $r.Recognize([TimeSpan]::FromSeconds(25))
  if ($res) { ConvertTo-Json -InputObject @{ text = $res.Text; confidence = $res.Confidence } -Compress } else { '{"text":""}' }
  $r.Dispose()
} catch {
  ConvertTo-Json -InputObject @{ error = $_.Exception.Message } -Compress
}
