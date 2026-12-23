# Aperta Shift+F<n> de verdade, ou poe um texto na area de transferencia, ou tira uma foto da tela.
param([string]$acao, [string]$valor)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace W -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'
if ($acao -eq 'tecla') {
  $vk = 0x6F + [int]$valor
  [W.K]::keybd_event(0x10, 0, 0, [UIntPtr]::Zero); [W.K]::keybd_event($vk, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 60
  [W.K]::keybd_event($vk, 0, 2, [UIntPtr]::Zero); [W.K]::keybd_event(0x10, 0, 2, [UIntPtr]::Zero)
} elseif ($acao -eq 'copiar') {
  Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 $valor)
} elseif ($acao -eq 'foto') {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $i.Save($valor)
  $i.Save([System.IO.Path]::ChangeExtension($valor, '.jpg'), [System.Drawing.Imaging.ImageFormat]::Jpeg)
}
