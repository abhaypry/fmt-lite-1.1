# Dumps every table of an FMT Pro .mdb (MS Access / Jet 3, password IndoFmt) to JSON,
# one <TABLE>.json (rows) and <TABLE>.cols.txt (column:type) per table.
# Read-only: run it on a COPY of the file (dev/import-fmtpro.mjs copies it first).
# Needs 32-bit Windows PowerShell for Microsoft.Jet.OLEDB.4.0:
#   C:\Windows\SysWOW64\WindowsPowerShell\v1.0\powershell.exe -File export-mdb.ps1 <file.mdb> <outDir>
param([Parameter(Mandatory)] [string]$File, [Parameter(Mandatory)] [string]$Out)
$ErrorActionPreference = 'Stop'
$c = New-Object System.Data.OleDb.OleDbConnection("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$File;Jet OLEDB:Database Password=IndoFmt;Mode=Read")
$c.Open()
New-Item -ItemType Directory -Force $Out | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
foreach ($r in ($c.GetSchema('Tables') | Where-Object { $_.TABLE_TYPE -eq 'TABLE' })) {
  $n = $r.TABLE_NAME
  $da = New-Object System.Data.OleDb.OleDbDataAdapter("select * from [$n]", $c)
  $dt = New-Object System.Data.DataTable
  [void]$da.Fill($dt)
  $rows = New-Object System.Collections.Generic.List[object]
  foreach ($row in $dt.Rows) {
    $o = [ordered]@{}
    foreach ($col in $dt.Columns) {
      $v = $row[$col.ColumnName]
      if ($v -is [DBNull]) { $v = $null } elseif ($v -is [DateTime]) { $v = $v.ToString('yyyy-MM-dd HH:mm:ss') }
      $o[$col.ColumnName] = $v
    }
    $rows.Add([pscustomobject]$o)
  }
  [System.IO.File]::WriteAllText("$Out\$n.cols.txt", (($dt.Columns | ForEach-Object { $_.ColumnName + ':' + $_.DataType.Name }) -join ','), $utf8)
  [System.IO.File]::WriteAllText("$Out\$n.json", (ConvertTo-Json -InputObject $rows.ToArray() -Depth 3 -Compress), $utf8)
}
$c.Close()
