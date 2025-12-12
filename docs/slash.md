## Slash accounts 

The following accounts play a role in slashing.

1. SlashEvent: account that store a slash event
2. CoordinatorPoolConfig.slash_custody address of the token account where slash funds end up in
3. DelegationRecord.next_slash_event_index

# Slash workflow

1. a slash event for a coordinator is created by an admin/authority
2. the coordinator positions are slashed right away(is this true?)
3. slashed means, amounts in positions reduced by the slash_ratio and the tokens slashed are transferred from the user slash account(deposit account) into the slash custody
4. on every claim the last processed slash event is checked and before claiming the open slash events should be processed(one by one or?). These are separate instrucitons to execute
5. before someone can claim the DelegationRecord need to have been creating in claim? So before you can slahs someones positions a claims needs to have beeen run(how docuent this?) 
6. to slash all accounts that have posision open on e slashed coordiantor, slash needs to be run on all of them in the same epoch. Because of this it should be permissionless instruction that gets scheduled





