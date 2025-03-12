## Install

Add Prettier and Prettier - Code formatter (Rust) to your IDE. 


## Local debugging of js package

1. in the root dir: npm link
2. in the client root dir: npm link @crunchdao/crunch-client
3. build the js package: yarn tsup
4. start the client application
5. make changes, run 3 again
 
 * yarn tsup: build js dist
 * yarn changeset: create a new js client changeset

## Release rust onchain coordinator program 

https://github.com/crunchdao/crunchdao-protocol/actions/workflows/release_devnet.yml

## Release js package

1. https://github.com/crunchdao/crunchdao-protocol/actions/workflows/release_coordinator_client.yml
2. A release version PR should have been created
3. Merge if you like it
4. run 1 again, it will release the package
