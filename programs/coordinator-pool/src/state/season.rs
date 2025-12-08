use anchor_lang::prelude::*;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct Season {
    pub start_epoch: u64,
    pub end_epoch: u64,
    pub epoch_emission: u64,
    #[max_len(20)]
    pub coordinators: Vec<u64>,
}

impl Season {
    pub fn is_active(&self, current_epoch: u64) -> bool {
        self.start_epoch <= current_epoch && self.end_epoch >= current_epoch
    }
}

#[account]
#[derive(InitSpace)]
pub struct Seasons {
    pub bump: u8,
    #[max_len(12)]
    pub seasons: Vec<Season>,
}

impl Seasons {
    pub fn get_active_season(&self, current_epoch: u64) -> Option<&Season> {
        self.seasons
            .iter()
            .find(|season| season.start_epoch <= current_epoch && season.end_epoch >= current_epoch)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_season(start: u64, end: u64, emission: u64) -> Season {
        Season {
            start_epoch: start,
            end_epoch: end,
            epoch_emission: emission,
            coordinators: Vec::new(),
        }
    }

    #[test]
    fn test_get_active_season_returns_matching_season() {
        let seasons = Seasons {
            bump: 255,
            seasons: vec![
                create_test_season(100, 200, 1000),
                create_test_season(201, 300, 2000),
                create_test_season(301, 400, 3000),
            ],
        };

        // Test epoch within first season
        let active = seasons.get_active_season(150);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 100);
        assert_eq!(active.unwrap().end_epoch, 200);
        assert_eq!(active.unwrap().epoch_emission, 1000);

        // Test epoch within second season
        let active = seasons.get_active_season(250);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 201);
        assert_eq!(active.unwrap().epoch_emission, 2000);

        // Test epoch within third season
        let active = seasons.get_active_season(350);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 301);
        assert_eq!(active.unwrap().epoch_emission, 3000);
    }

    #[test]
    fn test_get_active_season_at_boundaries() {
        let seasons = Seasons {
            bump: 255,
            seasons: vec![
                create_test_season(100, 200, 1000),
                create_test_season(201, 300, 2000),
            ],
        };

        // Test at start of first season
        let active = seasons.get_active_season(100);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 100);

        // Test at end of first season
        let active = seasons.get_active_season(200);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 100);

        // Test at start of second season
        let active = seasons.get_active_season(201);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 201);

        // Test at end of second season
        let active = seasons.get_active_season(300);
        assert!(active.is_some());
        assert_eq!(active.unwrap().start_epoch, 201);
    }

    #[test]
    fn test_get_active_season_returns_none_before_all_seasons() {
        let seasons = Seasons {
            bump: 255,
            seasons: vec![
                create_test_season(100, 200, 1000),
                create_test_season(201, 300, 2000),
            ],
        };

        // Test epoch before any season starts
        let active = seasons.get_active_season(50);
        assert!(active.is_none());
    }
}
