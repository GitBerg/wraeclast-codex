# Janela com o nome do jogo e a foto de um bau: o alvo do teste do overlay.
param([string]$img)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form
$f.Text = 'Path of Exile 2'
$f.FormBorderStyle = 'None'
$f.StartPosition = 'Manual'
$f.Bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$f.BackgroundImage = [System.Drawing.Image]::FromFile($img)
$f.BackgroundImageLayout = 'Stretch'
$f.Add_Shown({ $f.Activate() })
[System.Windows.Forms.Application]::Run($f)
