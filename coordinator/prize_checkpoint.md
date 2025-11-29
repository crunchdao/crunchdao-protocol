1. Generate prize file
```
cd crunchz
python -m crunchz.payout.solana_checkpoint --no-execute --crunch bird-game-1.0 --env prod --wallet /home/prod/config/solana/bird-proposer.json --multisig jTXtbFxGJZ7JRvDG1abfF9f6F8RncP4zS5dfEaTKQZE
```

2. Check and Force ATA creation
```
yarn coordinator-cli config use m-proposer-birdgame

yarn coordinator-cli crunch check-prize-atas bird-game-1.0 ./coordinator/prize_payout_20251129.json
yarn run v1.22.22
$ npx tsx ./packages/coordinator-cli/src/index.ts crunch check-prize-atas bird-game-1.0 ./coordinator/prize_payout_20251129.json

════════════════════════════════════════════════════════════
Checking USDC ATAs for prize file ./coordinator/prize_payout_20251129.json
════════════════════════════════════════════════════════════


Prize File USDC ATA Check
Network: mainnet
Crunch: bird-game-1.0 (3yyzQgiSgKKBYcCe81B9zNkTbgFUChNwgQc965TcWfH7)
Prize File: ./coordinator/prize_payout_20251129.json
USDC Mint: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v

Processing 21 prize(s)...
Found 21 unique cruncher(s) to receive prizes


Account Status
  Index   Name                  Wallet        Prize (USDC)   Status      USDC ATA
  358     dusty-bluey           Hn6X...ztUo   343.64         ✓ Exists    tegz...s9U2
  177     plutos-farm           G6ZQ...km86   300.69         ✓ Exists    7cuK...D5cR
  325     smoggy-mahcih         CUYT...s9mq   300.69         ✓ Exists    FcuA...CEss
  375     stone-river           Fbwa...WhUc   214.78         ✗ Missing   -
  186     closed-charles        9TuN...TZKb   137.46         ✗ Missing   -
  33      artistic-ivan         5YxE...DRzT   128.87         ✗ Missing   -
  105     multiple-t            5wSb...UK7G   128.87         ✗ Missing   -
  108     trottefox             5Kqq...5pf4   128.87         ✓ Exists    7YUa...maU5
  313     narrow-dmitry         EkFq...bQPt   128.87         ✗ Missing   -
  45      lcrm                  5tVf...vNbZ   85.91          ✗ Missing   -
  240     exclusive-byte        FTae...yNi8   85.91          ✗ Missing   -
  241     dependent-data        9wGH...w4Vz   85.91          ✗ Missing   -
  334     contemporary-olga     NYio...gLe6   85.91          ✗ Missing   -
  17      capitalist-kanav      4MBa...yTwx   42.96          ✗ Missing   -
  20      anxious-james         eNP5...HuqM   42.96          ✓ Exists    doy6...jr7c
  183     philosophical-adrin   5HUv...5wiP   42.96          ✗ Missing   -
  189     productive-guhan      DNcr...Ht3Y   42.96          ✗ Missing   -
  197     impressive-yodharin   4DmE...YtU9   42.96          ✗ Missing   -
  317     melted-panat          8ENQ...FSE6   42.96          ✗ Missing   -
  329     latin-sumalee         A9kb...zhdx   42.96          ✗ Missing   -
  331     rough-aika            C1uB...AUpG   42.96          ✓ Exists    Hd3g...VGQ7

Summary
  Total Crunchers:      21
  Total Prize Amount:   2500.06 USDC
  With USDC ATA:        6
  Missing USDC ATA:     15

⚠️  Missing Accounts Found
15 cruncher wallet(s) don't have USDC Associated Token Accounts
Run with --create flag to create them automatically
Error checking prize file USDC ATAs: Error: 15 cruncher wallet(s) missing USDC Associated Token Accounts
    at CheckPrizeAtasCommand.execute (/Users/boris/projects/crunch/crunchdao-protocol/packages/coordinator-cli/src/commands/check-prize-atas.ts:191:15)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
    at async <anonymous> (/Users/boris/projects/crunch/crunchdao-protocol/packages/coordinator-cli/src/index.ts:275:7)
    at async Command.<anonymous> (/Users/boris/projects/crunch/crunchdao-protocol/packages/coordinator-cli/src/index.ts:27:7)
⚠️  Error: 15 cruncher wallet(s) missing USDC Associated Token Accounts
   Time: 11/29/2025, 12:17:58 PM
error Command failed with exit code 1.
info Visit https://yarnpkg.com/en/docs/cli/run for documentation about this command.
```