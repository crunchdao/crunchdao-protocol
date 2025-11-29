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

3. force ATA creation

```
(base) ➜  ~/projects/crunch/crunchdao-protocol git:(force_ata_test) ✗ yarn coordinator-cli crunch check-prize-atas bird-game-1.0 ./coordinator/prize_payout_20251129.json --create
yarn run v1.22.22
$ npx tsx ./packages/coordinator-cli/src/index.ts crunch check-prize-atas bird-game-1.0 ./coordinator/prize_payout_20251129.json --create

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

✓ Created USDC ATA for multiple-t (9f449GmJ...)
✓ Created USDC ATA for narrow-dmitry (9xLDBBs2...)
✓ Created USDC ATA for lcrm (D7EDrQgc...)
✓ Created USDC ATA for exclusive-byte (4d3AxK9X...)
✓ Created USDC ATA for dependent-data (Djshep8L...)
✓ Created USDC ATA for contemporary-olga (4dmBDY42...)
✓ Created USDC ATA for capitalist-kanav (2zb9x88A...)
✓ Created USDC ATA for philosophical-adrin (DsgviAX4...)
✓ Created USDC ATA for productive-guhan (5wffr3hR...)
✓ Created USDC ATA for impressive-yodharin (5wkHQvFP...)
✓ Created USDC ATA for melted-panat (FUDyiXrc...)
✓ Created USDC ATA for latin-sumalee (DZJVDZNS...)

Account Status
  Index   Name                  Wallet        Prize (USDC)   Status    USDC ATA
  358     dusty-bluey           Hn6X...ztUo   343.64         ✓ Ready   tegz...s9U2
  177     plutos-farm           G6ZQ...km86   300.69         ✓ Ready   7cuK...D5cR
  325     smoggy-mahcih         CUYT...s9mq   300.69         ✓ Ready   FcuA...CEss
  375     stone-river           Fbwa...WhUc   214.78         ✓ Ready   3dRY...mCM7
  186     closed-charles        9TuN...TZKb   137.46         ✓ Ready   CMyJ...B4mS
  33      artistic-ivan         5YxE...DRzT   128.87         ✓ Ready   AXuY...Q4aR
  105     multiple-t            5wSb...UK7G   128.87         ✓ Ready   CDcN...s1b2
  108     trottefox             5Kqq...5pf4   128.87         ✓ Ready   7YUa...maU5
  313     narrow-dmitry         EkFq...bQPt   128.87         ✓ Ready   E56V...RRST
  45      lcrm                  5tVf...vNbZ   85.91          ✓ Ready   5nCs...ppzA
  240     exclusive-byte        FTae...yNi8   85.91          ✓ Ready   9um1...TBWb
  241     dependent-data        9wGH...w4Vz   85.91          ✓ Ready   5mPE...1gEP
  334     contemporary-olga     NYio...gLe6   85.91          ✓ Ready   UV5D...aD5w
  17      capitalist-kanav      4MBa...yTwx   42.96          ✓ Ready   94Xt...6TTD
  20      anxious-james         eNP5...HuqM   42.96          ✓ Ready   doy6...jr7c
  183     philosophical-adrin   5HUv...5wiP   42.96          ✓ Ready   GxpC...qUAk
  189     productive-guhan      DNcr...Ht3Y   42.96          ✓ Ready   Dbhn...QoKC
  197     impressive-yodharin   4DmE...YtU9   42.96          ✓ Ready   EW9k...Byed
  317     melted-panat          8ENQ...FSE6   42.96          ✓ Ready   Zs2A...g9QP
  329     latin-sumalee         A9kb...zhdx   42.96          ✓ Ready   DPuc...6zn8
  331     rough-aika            C1uB...AUpG   42.96          ✓ Ready   Hd3g...VGQ7

Summary
  Total Crunchers:      21
  Total Prize Amount:   2500.06 USDC
  With USDC ATA:        21
  Missing USDC ATA:     0

✅ All cruncher USDC Associated Token Accounts ready

✅ USDC ATA check completed successfully
✨  Done in 10.69s.
(base) ➜  ~/projects/crunch/crunchdao-protocol git:(force_ata_test) ✗
```

4. create checkpoint
```
(base) ➜  ~/projects/crunch/crunchdao-protocol git:(main) yarn coordinator-cli crunch checkpoint-create bird-game-1.0 ./coordinator/prize_payout_20251129.json
yarn run v1.22.22
$ npx tsx ./packages/coordinator-cli/src/index.ts crunch checkpoint-create bird-game-1.0 ./coordinator/prize_payout_20251129.json
🔄 Preparing prizes...
✅ Prepared 21 prizes

Prepared Prizes Preview for: bird-game-1.0
════════════════════════════════════════════════════════════════════════════════
┌─────┬───────────────┬────────────┬──────────────────┬─────────────────────────┐
│ #   │ Amount (USDC) │ Cruncher … │ Cruncher Name    │ Status                  │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ 1   │ 343.640000    │ 358        │ dusty-bluey      │ ✓ Ready                 │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ 2   │ 300.690000    │ 177        │ plutos-farm      │ ✓ Ready                 │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ 3   │ 300.690000    │ 325        │ smoggy-mahcih    │ ✓ Ready                 │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ 4   │ 214.780000    │ 375        │ stone-river      │ ✓ Ready                 │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ 5   │ 137.460000    │ 186        │ closed-charles   │ ✓ Ready                 │
├─────┼───────────────┼────────────┼──────────────────┼─────────────────────────┤
│ ... │ +1202.800000  │            │ +16 more         │                         │
└─────┴───────────────┴────────────┴──────────────────┴─────────────────────────┘

Prepared Prizes Summary
──────────────────────────────────────────────────
┌─────────────────────────┬──────────────────────────────┐
│ Original Prizes         │ 21                           │
├─────────────────────────┼──────────────────────────────┤
│ Prepared Prizes         │ 21                           │
├─────────────────────────┼──────────────────────────────┤
│ Unique Crunchers        │ 21                           │
├─────────────────────────┼──────────────────────────────┤
│ Grouping Reduction      │ 0                            │
├─────────────────────────┼──────────────────────────────┤
│ Total Payout            │ 2500.060000 USDC             │
├─────────────────────────┼──────────────────────────────┤
│ Token Accounts          │ ✓ Created                    │
└─────────────────────────┴──────────────────────────────┘
════════════════════════════════════════════════════════════════════════════════

Do you want to create this checkpoint with 21 prepared prizes? (y/N): y
Preparing multisig batch proposal

Multisig Details
  Address:      jTXt...KQZE
  Vault:        Hgi5...FZvw
  Proposer:     7N7R...VvTS
  Threshold:    2/3 signatures required
  Next Batch:   #21

Creating batch with 1 instruction(s)...

✅ Batch proposal created successfully!

┌────────────────────┬───────────────────────────────────────────────────────────────────────────────────────────┐
│ Batch ID           │ #21                                                                                       │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Transactions       │ 1                                                                                         │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Review URL         │ https://app.squads.so/squads/Hgi54e1hkcfbRD2gJq5fDfVUoF4AGZUy5Yoq3m3tFZvw/transactions/21 │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Proposal Signature │ 48ynEB3gmmibABVHYEMrDssw4RMhKmYFim6vQQKYer7ZhAmKbDK44quLtu9rJwd3VfzxBT1PYPsXW32csx4TDpC   │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Description:       │ Create checkpoint for "bird-game-1.0" with 21 prizes (2500.060000 USDC total):            │
│                    │ 1. dusty-bluey: 343.640000 USDC                                                           │
│                    │ 2. plutos-farm: 300.690000 USDC                                                           │
│                    │ 3. smoggy-mahcih: 300.690000 USDC                                                         │
│                    │ 4. stone-river: 214.780000 USDC                                                           │
│                    │ 5. closed-charles: 137.460000 USDC                                                        │
│                    │ 6. artistic-ivan: 128.870000 USDC                                                         │
│                    │ 7. multiple-t: 128.870000 USDC                                                            │
│                    │ 8. trottefox: 128.870000 USDC                                                             │
│                    │ 9. narrow-dmitry: 128.870000 USDC                                                         │
│                    │ 10. lcrm: 85.910000 USDC                                                                  │
│                    │ ... and 11 more prizes                                                                    │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Status             │ Awaiting Approvals                                                                        │
├────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────┤
│ Required           │ 2 of 3 signatures                                                                         │
└────────────────────┴───────────────────────────────────────────────────────────────────────────────────────────┘

💡 Next: Ask other multisig members to approve this batch proposal
⚠️  Note: All transactions execute atomically after 2 approvals

✅ Checkpoint created successfully proposal created
✨  Done in 33.90s.
(base) ➜  ~/projects/crunch/crunchdao-protocol git:(main)
```

```
https://app.squads.so/squads/Hgi54e1hkcfbRD2gJq5fDfVUoF4AGZUy5Yoq3m3tFZvw/transactions/7FKV6DMxX2CqrcYMdM7PsD3K72wdmZmqdYyrV2jqWppj
```