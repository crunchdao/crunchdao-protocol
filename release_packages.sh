cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/admin-cli
npm version patch
cd -

cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/coordinator-cli
npm version patch
cd -

cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/cruncher-cli
npm version patch
cd -

yarn build:cli

cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/admin-cli
npm publish
cd -

cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/coordinator-cli
npm publish
cd -

cd /Users/boris/projects/crunch/crunchdao-protocol/cli/packages/cruncher-cli
npm publish
cd -