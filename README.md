Local debugging of js package

1. in the root dir: npm link
2. in the client root dir: npm link @crunchdao/crunch-client
3. build the js package: yarn tsup
4. start the client application
5. make changes, run 3 again
 
 * yarn tsup: build js dist
 * yarn changeset: create a new js client changeset
