git clone --no-checkout git@github.com:crunchdao/contracts.git crunch-protocol
cd crunch-protocol
git filter-repo --subdirectory-filter crunchdao --force
git remote remove origin
git remote add origin git@github.com:crunchdao/crunch-protocol.git
git branch -M main
git push -u origin main
