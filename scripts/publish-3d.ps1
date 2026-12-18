$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$target='https://github.com/zinete/3d.git'
git fetch $target main
if($LASTEXITCODE){throw 'Fetch failed'}
$tree=git rev-parse HEAD:docs
if($LASTEXITCODE){throw 'Missing docs tree'}
if(((git ls-tree --name-only $tree) -join ',') -ne '.nojekyll,index.html'){throw 'Unexpected files in docs'}
if($tree -eq (git rev-parse 'FETCH_HEAD^{tree}')){return}
$commit=git commit-tree $tree -p FETCH_HEAD -m "Publish sculta-3d $(git rev-parse --short HEAD)"
if($LASTEXITCODE){throw 'Commit failed'}
git push $target "${commit}:refs/heads/main"
if($LASTEXITCODE){throw 'Push failed'}
