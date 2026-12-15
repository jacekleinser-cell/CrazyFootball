import { Team } from '../types';

export interface HistoricalCrazyBowl {
  number: number;
  roman: string;
  seasonYear: number;
  playedYear: number;
  championTeamId: string;
  runnerUpTeamId: string;
  championScore: number;
  runnerUpScore: number;
  mvpName: string;
  city: string;
  venue: string;
}

/**
 * Complete real-world championship history (Crazy Bowl I – LX) mapped to the 32 league franchises.
 * Note: Baltimore Colts titles map to Indianapolis (ind), Oakland/LA Raiders to Las Vegas (lv),
 * St. Louis/LA Rams to Los Angeles (la), San Diego Chargers to Los Angeles Chargers (lac).
 */
export const HISTORICAL_CRAZY_BOWLS: HistoricalCrazyBowl[] = [
  { number: 1, roman: 'I', seasonYear: 1966, playedYear: 1967, championTeamId: 'gb', runnerUpTeamId: 'kc', championScore: 35, runnerUpScore: 10, mvpName: 'Bart Starr', city: 'Los Angeles, CA', venue: 'LA Memorial Coliseum' },
  { number: 2, roman: 'II', seasonYear: 1967, playedYear: 1968, championTeamId: 'gb', runnerUpTeamId: 'lv', championScore: 33, runnerUpScore: 14, mvpName: 'Bart Starr', city: 'Miami, FL', venue: 'Orange Bowl' },
  { number: 3, roman: 'III', seasonYear: 1968, playedYear: 1969, championTeamId: 'nyj', runnerUpTeamId: 'ind', championScore: 16, runnerUpScore: 7, mvpName: 'Joe Namath', city: 'Miami, FL', venue: 'Orange Bowl' },
  { number: 4, roman: 'IV', seasonYear: 1969, playedYear: 1970, championTeamId: 'kc', runnerUpTeamId: 'min', championScore: 23, runnerUpScore: 7, mvpName: 'Len Dawson', city: 'New Orleans, LA', venue: 'Tulane Stadium' },
  { number: 5, roman: 'V', seasonYear: 1970, playedYear: 1971, championTeamId: 'ind', runnerUpTeamId: 'dal', championScore: 16, runnerUpScore: 13, mvpName: 'Chuck Howley', city: 'Miami, FL', venue: 'Orange Bowl' },
  { number: 6, roman: 'VI', seasonYear: 1971, playedYear: 1972, championTeamId: 'dal', runnerUpTeamId: 'mia', championScore: 24, runnerUpScore: 3, mvpName: 'Roger Staubach', city: 'New Orleans, LA', venue: 'Tulane Stadium' },
  { number: 7, roman: 'VII', seasonYear: 1972, playedYear: 1973, championTeamId: 'mia', runnerUpTeamId: 'was', championScore: 14, runnerUpScore: 7, mvpName: 'Jake Scott', city: 'Los Angeles, CA', venue: 'LA Memorial Coliseum' },
  { number: 8, roman: 'VIII', seasonYear: 1973, playedYear: 1974, championTeamId: 'mia', runnerUpTeamId: 'min', championScore: 24, runnerUpScore: 7, mvpName: 'Larry Csonka', city: 'Houston, TX', venue: 'Rice Stadium' },
  { number: 9, roman: 'IX', seasonYear: 1974, playedYear: 1975, championTeamId: 'pit', runnerUpTeamId: 'min', championScore: 16, runnerUpScore: 6, mvpName: 'Franco Harris', city: 'New Orleans, LA', venue: 'Tulane Stadium' },
  { number: 10, roman: 'X', seasonYear: 1975, playedYear: 1976, championTeamId: 'pit', runnerUpTeamId: 'dal', championScore: 21, runnerUpScore: 17, mvpName: 'Lynn Swann', city: 'Miami, FL', venue: 'Orange Bowl' },
  { number: 11, roman: 'XI', seasonYear: 1976, playedYear: 1977, championTeamId: 'lv', runnerUpTeamId: 'min', championScore: 32, runnerUpScore: 14, mvpName: 'Fred Biletnikoff', city: 'Pasadena, CA', venue: 'Rose Bowl' },
  { number: 12, roman: 'XII', seasonYear: 1977, playedYear: 1978, championTeamId: 'dal', runnerUpTeamId: 'den', championScore: 27, runnerUpScore: 10, mvpName: 'Harvey Martin & Randy White', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 13, roman: 'XIII', seasonYear: 1978, playedYear: 1979, championTeamId: 'pit', runnerUpTeamId: 'dal', championScore: 35, runnerUpScore: 31, mvpName: 'Terry Bradshaw', city: 'Miami, FL', venue: 'Orange Bowl' },
  { number: 14, roman: 'XIV', seasonYear: 1979, playedYear: 1980, championTeamId: 'pit', runnerUpTeamId: 'la', championScore: 31, runnerUpScore: 19, mvpName: 'Terry Bradshaw', city: 'Pasadena, CA', venue: 'Rose Bowl' },
  { number: 15, roman: 'XV', seasonYear: 1980, playedYear: 1981, championTeamId: 'lv', runnerUpTeamId: 'phi', championScore: 27, runnerUpScore: 10, mvpName: 'Jim Plunkett', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 16, roman: 'XVI', seasonYear: 1981, playedYear: 1982, championTeamId: 'sf', runnerUpTeamId: 'cin', championScore: 26, runnerUpScore: 21, mvpName: 'Joe Montana', city: 'Pontiac, MI', venue: 'Pontiac Silverdome' },
  { number: 17, roman: 'XVII', seasonYear: 1982, playedYear: 1983, championTeamId: 'was', runnerUpTeamId: 'mia', championScore: 27, runnerUpScore: 17, mvpName: 'John Riggins', city: 'Pasadena, CA', venue: 'Rose Bowl' },
  { number: 18, roman: 'XVIII', seasonYear: 1983, playedYear: 1984, championTeamId: 'lv', runnerUpTeamId: 'was', championScore: 38, runnerUpScore: 9, mvpName: 'Marcus Allen', city: 'Tampa, FL', venue: 'Tampa Stadium' },
  { number: 19, roman: 'XIX', seasonYear: 1984, playedYear: 1985, championTeamId: 'sf', runnerUpTeamId: 'mia', championScore: 38, runnerUpScore: 16, mvpName: 'Joe Montana', city: 'Stanford, CA', venue: 'Stanford Stadium' },
  { number: 20, roman: 'XX', seasonYear: 1985, playedYear: 1986, championTeamId: 'chi', runnerUpTeamId: 'ne', championScore: 46, runnerUpScore: 10, mvpName: 'Richard Dent', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 21, roman: 'XXI', seasonYear: 1986, playedYear: 1987, championTeamId: 'nyg', runnerUpTeamId: 'den', championScore: 39, runnerUpScore: 20, mvpName: 'Phil Simms', city: 'Pasadena, CA', venue: 'Rose Bowl' },
  { number: 22, roman: 'XXII', seasonYear: 1987, playedYear: 1988, championTeamId: 'was', runnerUpTeamId: 'den', championScore: 42, runnerUpScore: 10, mvpName: 'Doug Williams', city: 'San Diego, CA', venue: 'Jack Murphy Stadium' },
  { number: 23, roman: 'XXIII', seasonYear: 1988, playedYear: 1989, championTeamId: 'sf', runnerUpTeamId: 'cin', championScore: 20, runnerUpScore: 16, mvpName: 'Jerry Rice', city: 'Miami Gardens, FL', venue: 'Joe Robbie Stadium' },
  { number: 24, roman: 'XXIV', seasonYear: 1989, playedYear: 1990, championTeamId: 'sf', runnerUpTeamId: 'den', championScore: 55, runnerUpScore: 10, mvpName: 'Joe Montana', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 25, roman: 'XXV', seasonYear: 1990, playedYear: 1991, championTeamId: 'nyg', runnerUpTeamId: 'buf', championScore: 20, runnerUpScore: 19, mvpName: 'Ottis Anderson', city: 'Tampa, FL', venue: 'Tampa Stadium' },
  { number: 26, roman: 'XXVI', seasonYear: 1991, playedYear: 1992, championTeamId: 'was', runnerUpTeamId: 'buf', championScore: 37, runnerUpScore: 24, mvpName: 'Mark Rypien', city: 'Minneapolis, MN', venue: 'Metrodome' },
  { number: 27, roman: 'XXVII', seasonYear: 1992, playedYear: 1993, championTeamId: 'dal', runnerUpTeamId: 'buf', championScore: 52, runnerUpScore: 17, mvpName: 'Troy Aikman', city: 'Pasadena, CA', venue: 'Rose Bowl' },
  { number: 28, roman: 'XXVIII', seasonYear: 1993, playedYear: 1994, championTeamId: 'dal', runnerUpTeamId: 'buf', championScore: 30, runnerUpScore: 13, mvpName: 'Emmitt Smith', city: 'Atlanta, GA', venue: 'Georgia Dome' },
  { number: 29, roman: 'XXIX', seasonYear: 1994, playedYear: 1995, championTeamId: 'sf', runnerUpTeamId: 'lac', championScore: 49, runnerUpScore: 26, mvpName: 'Steve Young', city: 'Miami Gardens, FL', venue: 'Joe Robbie Stadium' },
  { number: 30, roman: 'XXX', seasonYear: 1995, playedYear: 1996, championTeamId: 'dal', runnerUpTeamId: 'pit', championScore: 27, runnerUpScore: 17, mvpName: 'Larry Brown', city: 'Tempe, AZ', venue: 'Sun Devil Stadium' },
  { number: 31, roman: 'XXXI', seasonYear: 1996, playedYear: 1997, championTeamId: 'gb', runnerUpTeamId: 'ne', championScore: 35, runnerUpScore: 21, mvpName: 'Desmond Howard', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 32, roman: 'XXXII', seasonYear: 1997, playedYear: 1998, championTeamId: 'den', runnerUpTeamId: 'gb', championScore: 31, runnerUpScore: 24, mvpName: 'Terrell Davis', city: 'San Diego, CA', venue: 'Qualcomm Stadium' },
  { number: 33, roman: 'XXXIII', seasonYear: 1998, playedYear: 1999, championTeamId: 'den', runnerUpTeamId: 'atl', championScore: 34, runnerUpScore: 19, mvpName: 'John Elway', city: 'Miami Gardens, FL', venue: 'Pro Player Stadium' },
  { number: 34, roman: 'XXXIV', seasonYear: 1999, playedYear: 2000, championTeamId: 'la', runnerUpTeamId: 'ten', championScore: 23, runnerUpScore: 16, mvpName: 'Kurt Warner', city: 'Atlanta, GA', venue: 'Georgia Dome' },
  { number: 35, roman: 'XXXV', seasonYear: 2000, playedYear: 2001, championTeamId: 'bal', runnerUpTeamId: 'nyg', championScore: 34, runnerUpScore: 7, mvpName: 'Ray Lewis', city: 'Tampa, FL', venue: 'Raymond James Stadium' },
  { number: 36, roman: 'XXXVI', seasonYear: 2001, playedYear: 2002, championTeamId: 'ne', runnerUpTeamId: 'la', championScore: 20, runnerUpScore: 17, mvpName: 'Tom Brady', city: 'New Orleans, LA', venue: 'Louisiana Superdome' },
  { number: 37, roman: 'XXXVII', seasonYear: 2002, playedYear: 2003, championTeamId: 'tb', runnerUpTeamId: 'lv', championScore: 48, runnerUpScore: 21, mvpName: 'Dexter Jackson', city: 'San Diego, CA', venue: 'Qualcomm Stadium' },
  { number: 38, roman: 'XXXVIII', seasonYear: 2003, playedYear: 2004, championTeamId: 'ne', runnerUpTeamId: 'car', championScore: 32, runnerUpScore: 29, mvpName: 'Tom Brady', city: 'Houston, TX', venue: 'Reliant Stadium' },
  { number: 39, roman: 'XXXIX', seasonYear: 2004, playedYear: 2005, championTeamId: 'ne', runnerUpTeamId: 'phi', championScore: 24, runnerUpScore: 21, mvpName: 'Deion Branch', city: 'Jacksonville, FL', venue: 'Alltel Stadium' },
  { number: 40, roman: 'XL', seasonYear: 2005, playedYear: 2006, championTeamId: 'pit', runnerUpTeamId: 'sea', championScore: 21, runnerUpScore: 10, mvpName: 'Hines Ward', city: 'Detroit, MI', venue: 'Ford Field' },
  { number: 41, roman: 'XLI', seasonYear: 2006, playedYear: 2007, championTeamId: 'ind', runnerUpTeamId: 'chi', championScore: 29, runnerUpScore: 17, mvpName: 'Peyton Manning', city: 'Miami Gardens, FL', venue: 'Dolphin Stadium' },
  { number: 42, roman: 'XLII', seasonYear: 2007, playedYear: 2008, championTeamId: 'nyg', runnerUpTeamId: 'ne', championScore: 17, runnerUpScore: 14, mvpName: 'Eli Manning', city: 'Glendale, AZ', venue: 'University of Phoenix Stadium' },
  { number: 43, roman: 'XLIII', seasonYear: 2008, playedYear: 2009, championTeamId: 'pit', runnerUpTeamId: 'ari', championScore: 27, runnerUpScore: 23, mvpName: 'Santonio Holmes', city: 'Tampa, FL', venue: 'Raymond James Stadium' },
  { number: 44, roman: 'XLIV', seasonYear: 2009, playedYear: 2010, championTeamId: 'no', runnerUpTeamId: 'ind', championScore: 31, runnerUpScore: 17, mvpName: 'Drew Brees', city: 'Miami Gardens, FL', venue: 'Sun Life Stadium' },
  { number: 45, roman: 'XLV', seasonYear: 2010, playedYear: 2011, championTeamId: 'gb', runnerUpTeamId: 'pit', championScore: 31, runnerUpScore: 25, mvpName: 'Aaron Rodgers', city: 'Arlington, TX', venue: 'Cowboys Stadium' },
  { number: 46, roman: 'XLVI', seasonYear: 2011, playedYear: 2012, championTeamId: 'nyg', runnerUpTeamId: 'ne', championScore: 21, runnerUpScore: 17, mvpName: 'Eli Manning', city: 'Indianapolis, IN', venue: 'Lucas Oil Stadium' },
  { number: 47, roman: 'XLVII', seasonYear: 2012, playedYear: 2013, championTeamId: 'bal', runnerUpTeamId: 'sf', championScore: 34, runnerUpScore: 31, mvpName: 'Joe Flacco', city: 'New Orleans, LA', venue: 'Mercedes-Benz Superdome' },
  { number: 48, roman: 'XLVIII', seasonYear: 2013, playedYear: 2014, championTeamId: 'sea', runnerUpTeamId: 'den', championScore: 43, runnerUpScore: 8, mvpName: 'Malcolm Smith', city: 'East Rutherford, NJ', venue: 'MetLife Stadium' },
  { number: 49, roman: 'XLIX', seasonYear: 2014, playedYear: 2015, championTeamId: 'ne', runnerUpTeamId: 'sea', championScore: 28, runnerUpScore: 24, mvpName: 'Tom Brady', city: 'Glendale, AZ', venue: 'University of Phoenix Stadium' },
  { number: 50, roman: '50', seasonYear: 2015, playedYear: 2016, championTeamId: 'den', runnerUpTeamId: 'car', championScore: 24, runnerUpScore: 10, mvpName: 'Von Miller', city: 'Santa Clara, CA', venue: "Levi's Stadium" },
  { number: 51, roman: 'LI', seasonYear: 2016, playedYear: 2017, championTeamId: 'ne', runnerUpTeamId: 'atl', championScore: 34, runnerUpScore: 28, mvpName: 'Tom Brady', city: 'Houston, TX', venue: 'NRG Stadium' },
  { number: 52, roman: 'LII', seasonYear: 2017, playedYear: 2018, championTeamId: 'phi', runnerUpTeamId: 'ne', championScore: 41, runnerUpScore: 33, mvpName: 'Nick Foles', city: 'Minneapolis, MN', venue: 'U.S. Bank Stadium' },
  { number: 53, roman: 'LIII', seasonYear: 2018, playedYear: 2019, championTeamId: 'ne', runnerUpTeamId: 'la', championScore: 13, runnerUpScore: 3, mvpName: 'Julian Edelman', city: 'Atlanta, GA', venue: 'Mercedes-Benz Stadium' },
  { number: 54, roman: 'LIV', seasonYear: 2019, playedYear: 2020, championTeamId: 'kc', runnerUpTeamId: 'sf', championScore: 31, runnerUpScore: 20, mvpName: 'Patrick Mahomes', city: 'Miami Gardens, FL', venue: 'Hard Rock Stadium' },
  { number: 55, roman: 'LV', seasonYear: 2020, playedYear: 2021, championTeamId: 'tb', runnerUpTeamId: 'kc', championScore: 31, runnerUpScore: 9, mvpName: 'Tom Brady', city: 'Tampa, FL', venue: 'Raymond James Stadium' },
  { number: 56, roman: 'LVI', seasonYear: 2021, playedYear: 2022, championTeamId: 'la', runnerUpTeamId: 'cin', championScore: 23, runnerUpScore: 20, mvpName: 'Cooper Kupp', city: 'Inglewood, CA', venue: 'SoFi Stadium' },
  { number: 57, roman: 'LVII', seasonYear: 2022, playedYear: 2023, championTeamId: 'kc', runnerUpTeamId: 'phi', championScore: 38, runnerUpScore: 35, mvpName: 'Patrick Mahomes', city: 'Glendale, AZ', venue: 'State Farm Stadium' },
  { number: 58, roman: 'LVIII', seasonYear: 2023, playedYear: 2024, championTeamId: 'kc', runnerUpTeamId: 'sf', championScore: 25, runnerUpScore: 22, mvpName: 'Patrick Mahomes', city: 'Paradise, NV', venue: 'Allegiant Stadium' },
  { number: 59, roman: 'LIX', seasonYear: 2024, playedYear: 2025, championTeamId: 'phi', runnerUpTeamId: 'kc', championScore: 40, runnerUpScore: 22, mvpName: 'Jalen Hurts', city: 'New Orleans, LA', venue: 'Caesars Superdome' },
  { number: 60, roman: 'LX', seasonYear: 2025, playedYear: 2026, championTeamId: 'sea', runnerUpTeamId: 'ne', championScore: 29, runnerUpScore: 13, mvpName: 'Kenneth Walker III', city: 'Santa Clara, CA', venue: "Levi's Stadium" }
];

export function getHistoricalCrazyBowlTitles(teamId: string): number {
  return HISTORICAL_CRAZY_BOWLS.filter(b => b.championTeamId === teamId).length;
}

export function getCrazyBowlRingLeaderboard(
  teams: Team[],
  dynastyHistory: { championTeamId: string }[] = []
): { team: Team; historicalTitles: number; dynastyTitles: number; totalTitles: number }[] {
  return teams
    .map(team => {
      const historicalTitles = getHistoricalCrazyBowlTitles(team.id);
      const dynastyTitles = dynastyHistory.filter(h => h.championTeamId === team.id).length;
      return {
        team,
        historicalTitles,
        dynastyTitles,
        totalTitles: historicalTitles + dynastyTitles
      };
    })
    .filter(row => row.totalTitles > 0)
    .sort((a, b) => b.totalTitles - a.totalTitles || b.dynastyTitles - a.dynastyTitles || a.team.city.localeCompare(b.team.city));
}
