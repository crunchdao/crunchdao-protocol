# create a token account for the crunch token for the user with wallet 27gj81wqwSb4GVs3m78FM3JSMgBGNWPvUNMSWqqABcp2
spl-token create-account C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC --owner 27gj81wqwSb4GVs3m78FM3JSMgBGNWPvUNMSWqqABcp2 --fee-payer /Users/boris/.config/solana/id.json

# mint tokens to the user, the active key should be the mint authority/owner of the token
spl-token mint C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC 100 GVoNwBAzbVfQpShyMn99Nv34iWo6THJ7K92B3fynpsi5