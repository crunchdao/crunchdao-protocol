Wait the entities now contain attirubtres that were not in
  the diagram. e.g bump, which has only value on the
  blockchain. It is now overfitted on the rust code. 
  Only the enum values can be copied from the rust code. Go over the diagram again [Image #1] and only
  use attributes fron that design in the entities, except the
  PK. That is not in the diagram but should be in the entities. 
  Also what needs to be kept is the updated_date and create_date.
  and for the entities that have and address we want to add the blocktime.
  This needs to be used to make sure we do not overwrite newer versions of accounts with older.
  For instance when you run a realtime sync but do a import of historical accounts while doing that. 