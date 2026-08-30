$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$edgeTts = Join-Path $projectRoot ".tools-venv\Scripts\edge-tts.exe"
$output = Join-Path $projectRoot "public\assets\audio\voice"
New-Item -ItemType Directory -Force $output | Out-Null

$voice = "zh-CN-YunjianNeural"
$cues = @(
    @{ File = "intro.mp3"; Text = "校尉，雾潮将至。请下令布防。"; Rate = "-7%"; Pitch = "-3Hz" },
    @{ File = "wave-alert.mp3"; Text = "敌袭！守住雾松关！"; Rate = "+3%"; Pitch = "-2Hz" },
    @{ File = "reinforce.mp3"; Text = "援军已至！"; Rate = "+6%"; Pitch = "-1Hz" },
    @{ File = "lightning.mp3"; Text = "符雷，落！"; Rate = "-2%"; Pitch = "-4Hz" },
    @{ File = "victory.mp3"; Text = "雾潮已退，关门无恙。"; Rate = "-10%"; Pitch = "-2Hz" },
    @{ File = "defeat.mp3"; Text = "关门失守。重整旗鼓，再战！"; Rate = "-8%"; Pitch = "-4Hz" }
)

foreach ($cue in $cues) {
    & $edgeTts `
        --voice $voice `
        --rate $cue.Rate `
        --pitch $cue.Pitch `
        --text $cue.Text `
        --write-media (Join-Path $output $cue.File)
    if ($LASTEXITCODE -ne 0) {
        throw "Edge TTS failed for $($cue.File)"
    }
}

Get-ChildItem $output -Filter "*.mp3" | Select-Object Name, Length
