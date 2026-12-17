@echo off
netsh advfirewall firewall add rule name="PC TV Box (Porta 3740)" dir=in action=allow protocol=TCP localport=3740 profile=private
echo Regra de Firewall liberada para a porta 3740 na rede Wi-Fi local!
pause
