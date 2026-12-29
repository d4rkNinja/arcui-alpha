/**
 * Tile grid maps: every region is one equal tile placed roughly where it sits, so small regions stay as readable and as
 * easy to press as large ones. Each entry is `code, name, column, row, weight, places`.
 */
export type TileSpec = [string, string, number, number, number, string]

export const usTiles: TileSpec[] = [
  ['AK', 'Alaska', 0, 0, 4, 'Anchorage, Fairbanks, Juneau'], ['ME', 'Maine', 11, 0, 5, 'Portland, Bangor, Augusta'],
  ['VT', 'Vermont', 10, 1, 3, 'Burlington, Montpelier, Rutland'], ['NH', 'New Hampshire', 11, 1, 7, 'Manchester, Nashua, Concord'],
  ['WA', 'Washington', 1, 2, 78, 'Seattle, Spokane, Tacoma'], ['ID', 'Idaho', 2, 2, 9, 'Boise, Idaho Falls, Pocatello'], ['MT', 'Montana', 3, 2, 6, 'Bozeman, Billings, Missoula'], ['ND', 'North Dakota', 4, 2, 4, 'Fargo, Bismarck, Grand Forks'], ['MN', 'Minnesota', 5, 2, 36, 'Minneapolis, Saint Paul, Rochester'], ['IL', 'Illinois', 6, 2, 71, 'Chicago, Naperville, Springfield'], ['WI', 'Wisconsin', 7, 2, 24, 'Madison, Milwaukee, Green Bay'], ['MI', 'Michigan', 8, 2, 38, 'Detroit, Ann Arbor, Grand Rapids'], ['NY', 'New York', 9, 2, 142, 'New York City, Buffalo, Albany'], ['RI', 'Rhode Island', 10, 2, 6, 'Providence, Warwick, Newport'], ['MA', 'Massachusetts', 11, 2, 68, 'Boston, Cambridge, Worcester'],
  ['OR', 'Oregon', 1, 3, 29, 'Portland, Eugene, Bend'], ['NV', 'Nevada', 2, 3, 16, 'Las Vegas, Reno, Henderson'], ['WY', 'Wyoming', 3, 3, 3, 'Cheyenne, Casper, Laramie'], ['SD', 'South Dakota', 4, 3, 4, 'Sioux Falls, Rapid City, Aberdeen'], ['IA', 'Iowa', 5, 3, 12, 'Des Moines, Cedar Rapids, Davenport'], ['IN', 'Indiana', 6, 3, 22, 'Indianapolis, Fort Wayne, Bloomington'], ['OH', 'Ohio', 7, 3, 44, 'Columbus, Cleveland, Cincinnati'], ['PA', 'Pennsylvania', 8, 3, 56, 'Philadelphia, Pittsburgh, Harrisburg'], ['NJ', 'New Jersey', 9, 3, 41, 'Jersey City, Newark, Princeton'], ['CT', 'Connecticut', 10, 3, 21, 'Stamford, Hartford, New Haven'],
  ['CA', 'California', 1, 4, 221, 'San Francisco, Los Angeles, San Diego'], ['UT', 'Utah', 2, 4, 27, 'Salt Lake City, Provo, Lehi'], ['CO', 'Colorado', 3, 4, 58, 'Denver, Boulder, Colorado Springs'], ['NE', 'Nebraska', 4, 4, 9, 'Omaha, Lincoln, Bellevue'], ['MO', 'Missouri', 5, 4, 23, 'Kansas City, St. Louis, Columbia'], ['KY', 'Kentucky', 6, 4, 13, 'Louisville, Lexington, Bowling Green'], ['WV', 'West Virginia', 7, 4, 4, 'Charleston, Morgantown, Huntington'], ['VA', 'Virginia', 8, 4, 45, 'Arlington, Richmond, Norfolk'], ['MD', 'Maryland', 9, 4, 31, 'Baltimore, Bethesda, Annapolis'], ['DE', 'Delaware', 10, 4, 8, 'Wilmington, Dover, Newark'],
  ['AZ', 'Arizona', 2, 5, 33, 'Phoenix, Tucson, Tempe'], ['NM', 'New Mexico', 3, 5, 7, 'Albuquerque, Santa Fe, Las Cruces'], ['KS', 'Kansas', 4, 5, 11, 'Overland Park, Wichita, Lawrence'], ['AR', 'Arkansas', 5, 5, 7, 'Little Rock, Bentonville, Fayetteville'], ['TN', 'Tennessee', 6, 5, 28, 'Nashville, Memphis, Knoxville'], ['NC', 'North Carolina', 7, 5, 47, 'Charlotte, Raleigh, Durham'], ['SC', 'South Carolina', 8, 5, 15, 'Charleston, Greenville, Columbia'], ['DC', 'District of Columbia', 9, 5, 26, 'Downtown, Capitol Hill, Navy Yard'],
  ['OK', 'Oklahoma', 4, 6, 10, 'Oklahoma City, Tulsa, Norman'], ['LA', 'Louisiana', 5, 6, 12, 'New Orleans, Baton Rouge, Lafayette'], ['MS', 'Mississippi', 6, 6, 5, 'Jackson, Gulfport, Oxford'], ['AL', 'Alabama', 7, 6, 11, 'Birmingham, Huntsville, Mobile'], ['GA', 'Georgia', 8, 6, 52, 'Atlanta, Savannah, Athens'],
  ['HI', 'Hawaii', 0, 7, 6, 'Honolulu, Hilo, Kahului'], ['TX', 'Texas', 4, 7, 118, 'Austin, Dallas, Houston'], ['FL', 'Florida', 9, 7, 87, 'Miami, Tampa, Orlando'],
]

export const canadaTiles: TileSpec[] = [
  ['YT', 'Yukon', 0, 0, 2, 'Whitehorse, Dawson City, Watson Lake'], ['NT', 'Northwest Territories', 1, 0, 2, 'Yellowknife, Hay River, Inuvik'], ['NU', 'Nunavut', 2, 0, 1, 'Iqaluit, Rankin Inlet, Arviat'],
  ['BC', 'British Columbia', 0, 1, 64, 'Vancouver, Victoria, Kelowna'], ['AB', 'Alberta', 1, 1, 49, 'Calgary, Edmonton, Red Deer'], ['SK', 'Saskatchewan', 2, 1, 11, 'Saskatoon, Regina, Moose Jaw'], ['MB', 'Manitoba', 3, 1, 13, 'Winnipeg, Brandon, Steinbach'], ['ON', 'Ontario', 4, 1, 162, 'Toronto, Ottawa, Waterloo'], ['QC', 'Quebec', 5, 1, 83, 'Montreal, Quebec City, Sherbrooke'], ['NL', 'Newfoundland and Labrador', 6, 1, 5, 'St. John’s, Corner Brook, Gander'],
  ['NB', 'New Brunswick', 4, 2, 7, 'Moncton, Fredericton, Saint John'], ['PE', 'Prince Edward Island', 5, 2, 2, 'Charlottetown, Summerside, Stratford'], ['NS', 'Nova Scotia', 6, 2, 12, 'Halifax, Sydney, Truro'],
]

export const europeTiles: TileSpec[] = [
  ['IS', 'Iceland', 0, 0, 3, 'Reykjavik, Akureyri, Kopavogur'], ['NO', 'Norway', 3, 0, 27, 'Oslo, Bergen, Trondheim'], ['SE', 'Sweden', 4, 0, 46, 'Stockholm, Gothenburg, Malmö'], ['FI', 'Finland', 5, 0, 22, 'Helsinki, Espoo, Tampere'],
  ['IE', 'Ireland', 0, 1, 31, 'Dublin, Cork, Galway'], ['GB', 'United Kingdom', 1, 1, 164, 'London, Manchester, Edinburgh'], ['NL', 'Netherlands', 2, 1, 61, 'Amsterdam, Rotterdam, Utrecht'], ['DK', 'Denmark', 3, 1, 29, 'Copenhagen, Aarhus, Odense'], ['EE', 'Estonia', 5, 1, 9, 'Tallinn, Tartu, Narva'],
  ['BE', 'Belgium', 1, 2, 24, 'Brussels, Antwerp, Ghent'], ['LU', 'Luxembourg', 2, 2, 5, 'Luxembourg City, Esch, Differdange'], ['DE', 'Germany', 3, 2, 131, 'Berlin, Munich, Hamburg'], ['PL', 'Poland', 4, 2, 34, 'Warsaw, Kraków, Wrocław'], ['LV', 'Latvia', 5, 2, 6, 'Riga, Liepāja, Daugavpils'],
  ['FR', 'France', 1, 3, 97, 'Paris, Lyon, Toulouse'], ['CH', 'Switzerland', 2, 3, 43, 'Zurich, Geneva, Basel'], ['AT', 'Austria', 3, 3, 21, 'Vienna, Graz, Linz'], ['CZ', 'Czechia', 4, 3, 17, 'Prague, Brno, Ostrava'], ['LT', 'Lithuania', 5, 3, 8, 'Vilnius, Kaunas, Klaipėda'],
  ['PT', 'Portugal', 0, 4, 18, 'Lisbon, Porto, Braga'], ['ES', 'Spain', 1, 4, 52, 'Madrid, Barcelona, Valencia'], ['IT', 'Italy', 3, 4, 48, 'Milan, Rome, Turin'], ['HU', 'Hungary', 4, 4, 9, 'Budapest, Debrecen, Szeged'], ['RO', 'Romania', 5, 4, 16, 'Bucharest, Cluj-Napoca, Iași'],
  ['GR', 'Greece', 4, 5, 11, 'Athens, Thessaloniki, Patras'], ['BG', 'Bulgaria', 5, 5, 8, 'Sofia, Plovdiv, Varna'],
]
