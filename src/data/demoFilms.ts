import type { Collection, Credit, Title } from '@/lib/types';

/**
 * DEMONSTRATION DATASET.
 * Real films with hand-entered basic facts (year, runtime, director, principal cast, genres).
 * `demo` scores are ILLUSTRATIVE approximations of general critical consensus, not provider data.
 * Budget/revenue are approximate and only supplied for a few titles so the UI exercises "unknown" handling.
 * No posters, synopses or ratings are scraped; artwork is generated. Connect TMDB for the real thing.
 */

export const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const credit = (name: string): Credit => ({ personId: `p:${slug(name)}`, name });
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

interface X { c?: string; l?: string; col?: string; ord?: number; story?: number; score?: number; date?: string; budget?: number; rev?: number; w?: string; s?: string; cert?: string }
type Row = [id: string, title: string, year: number, runtime: number, genres: string, directors: string, cast: string, x: X];

const ROWS: Row[] = [
  ['the-godfather', 'The Godfather', 1972, 175, 'Crime|Drama', 'Francis Ford Coppola', 'Marlon Brando|Al Pacino|James Caan|Robert Duvall|Diane Keaton', { c: 'US', col: 'godfather', ord: 1, score: 8.7, date: '1972-03-24', w: 'Mario Puzo|Francis Ford Coppola', s: 'The ageing patriarch of a New York crime family hands control to his reluctant youngest son.' }],
  ['the-godfather-part-ii', 'The Godfather Part II', 1974, 202, 'Crime|Drama', 'Francis Ford Coppola', 'Al Pacino|Robert De Niro|Robert Duvall|Diane Keaton|John Cazale', { c: 'US', col: 'godfather', ord: 2, score: 8.6, w: 'Francis Ford Coppola|Mario Puzo', s: 'Michael Corleone consolidates power while the young Vito builds his empire in flashback.' }],
  ['the-godfather-part-iii', 'The Godfather Part III', 1990, 162, 'Crime|Drama', 'Francis Ford Coppola', 'Al Pacino|Diane Keaton|Andy Garcia|Talia Shire', { c: 'US', col: 'godfather', ord: 3, score: 7.1, s: 'An ageing Michael Corleone seeks to legitimise the family and is drawn back into violence.' }],
  ['pulp-fiction', 'Pulp Fiction', 1994, 154, 'Crime|Thriller', 'Quentin Tarantino', 'John Travolta|Samuel L. Jackson|Uma Thurman|Bruce Willis|Tim Roth', { c: 'US', score: 8.5, date: '1994-10-14', w: 'Quentin Tarantino|Roger Avary', s: 'Interwoven stories of Los Angeles hitmen, a boxer and a gangster\'s wife.' }],
  ['batman-begins', 'Batman Begins', 2005, 140, 'Action|Crime|Drama', 'Christopher Nolan', 'Christian Bale|Michael Caine|Liam Neeson|Gary Oldman|Morgan Freeman|Cillian Murphy', { c: 'US', col: 'dark-knight', ord: 1, score: 7.7, s: 'Bruce Wayne trains abroad and returns to Gotham to fight corruption as Batman.' }],
  ['the-dark-knight', 'The Dark Knight', 2008, 152, 'Action|Crime|Drama', 'Christopher Nolan', 'Christian Bale|Heath Ledger|Aaron Eckhart|Michael Caine|Gary Oldman|Morgan Freeman', { c: 'US', col: 'dark-knight', ord: 2, score: 8.5, date: '2008-07-18', budget: 185e6, rev: 1006e6, w: 'Jonathan Nolan|Christopher Nolan', s: 'Batman faces the Joker, an anarchic criminal who pushes Gotham to its limits.' }],
  ['the-dark-knight-rises', 'The Dark Knight Rises', 2012, 164, 'Action|Crime|Drama', 'Christopher Nolan', 'Christian Bale|Tom Hardy|Anne Hathaway|Gary Oldman|Michael Caine|Joseph Gordon-Levitt', { c: 'US', col: 'dark-knight', ord: 3, score: 7.8, s: 'Eight years on, Batman returns to confront the masked mercenary Bane.' }],
  ['inception', 'Inception', 2010, 148, 'Science Fiction|Action|Thriller', 'Christopher Nolan', 'Leonardo DiCaprio|Joseph Gordon-Levitt|Elliot Page|Tom Hardy|Cillian Murphy|Michael Caine', { c: 'US', score: 8.4, date: '2010-07-16', budget: 160e6, rev: 839e6, w: 'Christopher Nolan', s: 'A thief who steals secrets through dreams is offered a chance to plant an idea instead.' }],
  ['interstellar', 'Interstellar', 2014, 169, 'Science Fiction|Drama|Adventure', 'Christopher Nolan', 'Matthew McConaughey|Anne Hathaway|Jessica Chastain|Michael Caine|Matt Damon', { c: 'US', score: 8.4, date: '2014-11-07', budget: 165e6, rev: 774e6, s: 'Explorers travel through a wormhole in search of a new home for humanity.' }],
  ['memento', 'Memento', 2000, 113, 'Mystery|Thriller', 'Christopher Nolan', 'Guy Pearce|Carrie-Anne Moss|Joe Pantoliano', { c: 'US', score: 8.2, s: 'A man with short-term memory loss hunts his wife\'s killer using notes and tattoos.' }],
  ['the-prestige', 'The Prestige', 2006, 130, 'Drama|Mystery|Science Fiction', 'Christopher Nolan', 'Hugh Jackman|Christian Bale|Michael Caine|Scarlett Johansson|David Bowie', { c: 'US', score: 8.2, s: 'Two rival magicians escalate a bitter feud over the ultimate illusion.' }],
  ['oppenheimer', 'Oppenheimer', 2023, 180, 'Drama|History', 'Christopher Nolan', 'Cillian Murphy|Emily Blunt|Matt Damon|Robert Downey Jr.', { c: 'US', score: 8.1, date: '2023-07-21', s: 'The story of J. Robert Oppenheimer and the creation of the atomic bomb.' }],
  ['parasite', 'Parasite', 2019, 132, 'Thriller|Drama|Comedy', 'Bong Joon-ho', 'Song Kang-ho|Lee Sun-kyun|Cho Yeo-jeong|Choi Woo-shik|Park So-dam', { c: 'KR', l: 'ko', score: 8.5, date: '2019-05-30', budget: 11.4e6, rev: 263e6, w: 'Bong Joon-ho|Han Jin-won', s: 'A poor family schemes its way into the household of a wealthy one, with unforeseen consequences.' }],
  ['memories-of-murder', 'Memories of Murder', 2003, 131, 'Crime|Drama|Mystery', 'Bong Joon-ho', 'Song Kang-ho|Kim Sang-kyung', { c: 'KR', l: 'ko', score: 8.1, s: 'Provincial detectives hunt Korea\'s first serial killer in 1986.' }],
  ['oldboy', 'Oldboy', 2003, 120, 'Thriller|Mystery|Action', 'Park Chan-wook', 'Choi Min-sik|Yoo Ji-tae', { c: 'KR', l: 'ko', score: 8.2, s: 'A man imprisoned for fifteen years without explanation is suddenly released and seeks answers.' }],
  ['spirited-away', 'Spirited Away', 2001, 125, 'Animation|Fantasy|Family', 'Hayao Miyazaki', 'Rumi Hiiragi|Miyu Irino', { c: 'JP', l: 'ja', score: 8.5, date: '2001-07-20', s: 'A girl wanders into a world of spirits and must work to free her parents.' }],
  ['my-neighbor-totoro', 'My Neighbor Totoro', 1988, 86, 'Animation|Fantasy|Family', 'Hayao Miyazaki', 'Noriko Hidaka|Chika Sakamoto', { c: 'JP', l: 'ja', score: 8.1, s: 'Two sisters move to the countryside and befriend gentle forest spirits.' }],
  ['princess-mononoke', 'Princess Mononoke', 1997, 134, 'Animation|Fantasy|Adventure', 'Hayao Miyazaki', 'Yoji Matsuda|Yuriko Ishida', { c: 'JP', l: 'ja', score: 8.3, s: 'A cursed prince is caught between forest gods and an iron-working town.' }],
  ['seven-samurai', 'Seven Samurai', 1954, 207, 'Action|Drama', 'Akira Kurosawa', 'Toshiro Mifune|Takashi Shimura', { c: 'JP', l: 'ja', score: 8.6, s: 'A village of farmers hires seven masterless samurai to defend against bandits.' }],
  ['rashomon', 'Rashomon', 1950, 88, 'Crime|Drama|Mystery', 'Akira Kurosawa', 'Toshiro Mifune|Machiko Kyo|Masayuki Mori', { c: 'JP', l: 'ja', score: 8.2, s: 'Witnesses give contradictory accounts of a samurai\'s death.' }],
  ['yojimbo', 'Yojimbo', 1961, 110, 'Action|Drama', 'Akira Kurosawa', 'Toshiro Mifune', { c: 'JP', l: 'ja', score: 8.0, s: 'A wandering swordsman plays two rival gangs against each other in a corrupt town.' }],
  ['casablanca', 'Casablanca', 1942, 102, 'Drama|Romance', 'Michael Curtiz', 'Humphrey Bogart|Ingrid Bergman|Paul Henreid|Claude Rains', { c: 'US', score: 8.2, date: '1942-11-26', s: 'A cynical nightclub owner in wartime Morocco must choose between love and a greater cause.' }],
  ['citizen-kane', 'Citizen Kane', 1941, 119, 'Drama|Mystery', 'Orson Welles', 'Orson Welles|Joseph Cotten|Dorothy Comingore', { c: 'US', score: 8.0, s: 'Reporters investigate the meaning of a media tycoon\'s dying word.' }],
  ['vertigo', 'Vertigo', 1958, 128, 'Mystery|Thriller|Romance', 'Alfred Hitchcock', 'James Stewart|Kim Novak', { c: 'US', score: 8.1, s: 'A retired detective with a fear of heights becomes obsessed with a woman he is hired to follow.' }],
  ['psycho', 'Psycho', 1960, 109, 'Horror|Thriller', 'Alfred Hitchcock', 'Anthony Perkins|Janet Leigh|Vera Miles', { c: 'US', score: 8.4, date: '1960-09-08', s: 'A thief on the run stops at an isolated motel run by a disturbed young man.' }],
  ['rear-window', 'Rear Window', 1954, 112, 'Mystery|Thriller', 'Alfred Hitchcock', 'James Stewart|Grace Kelly|Thelma Ritter', { c: 'US', score: 8.4, s: 'A housebound photographer suspects his neighbour of murder.' }],
  ['12-angry-men', '12 Angry Men', 1957, 96, 'Drama', 'Sidney Lumet', 'Henry Fonda|Lee J. Cobb|Martin Balsam', { c: 'US', score: 8.5, s: 'One juror\'s doubt forces eleven others to re-examine a murder case.' }],
  ['alien', 'Alien', 1979, 117, 'Horror|Science Fiction', 'Ridley Scott', 'Sigourney Weaver|Tom Skerritt|John Hurt|Ian Holm', { c: 'GB', col: 'alien', ord: 1, score: 8.1, date: '1979-05-25', s: 'The crew of a commercial spacecraft is stalked by a lethal creature.' }],
  ['aliens', 'Aliens', 1986, 137, 'Action|Science Fiction|Horror', 'James Cameron', 'Sigourney Weaver|Michael Biehn|Paul Reiser', { c: 'US', col: 'alien', ord: 2, score: 8.0, s: 'Ripley returns to the alien planet with a squad of colonial marines.' }],
  ['blade-runner', 'Blade Runner', 1982, 117, 'Science Fiction|Thriller', 'Ridley Scott', 'Harrison Ford|Rutger Hauer|Sean Young', { c: 'US', col: 'blade-runner', ord: 1, score: 7.9, s: 'A detective hunts rogue replicants in a rain-soaked future Los Angeles.' }],
  ['blade-runner-2049', 'Blade Runner 2049', 2017, 164, 'Science Fiction|Drama', 'Denis Villeneuve', 'Ryan Gosling|Harrison Ford|Ana de Armas', { c: 'US', col: 'blade-runner', ord: 2, score: 7.6, s: 'A new blade runner uncovers a secret that could upend what remains of society.' }],
  ['gladiator', 'Gladiator', 2000, 155, 'Action|Drama|Adventure', 'Ridley Scott', 'Russell Crowe|Joaquin Phoenix|Connie Nielsen', { c: 'US', score: 8.2, date: '2000-05-05', s: 'A betrayed Roman general becomes a gladiator and seeks revenge on the emperor.' }],
  ['the-terminator', 'The Terminator', 1984, 107, 'Action|Science Fiction|Thriller', 'James Cameron', 'Arnold Schwarzenegger|Michael Biehn|Linda Hamilton', { c: 'US', col: 'terminator', ord: 1, score: 7.7, date: '1984-10-26', s: 'A cyborg assassin is sent back in time to kill the mother of a future resistance leader.' }],
  ['terminator-2-judgment-day', 'Terminator 2: Judgment Day', 1991, 137, 'Action|Science Fiction|Thriller', 'James Cameron', 'Arnold Schwarzenegger|Linda Hamilton|Edward Furlong', { c: 'US', col: 'terminator', ord: 2, score: 8.1, s: 'A reprogrammed Terminator protects the young John Connor from a liquid-metal assassin.' }],
  ['titanic', 'Titanic', 1997, 194, 'Drama|Romance', 'James Cameron', 'Leonardo DiCaprio|Kate Winslet|Billy Zane', { c: 'US', score: 7.9, date: '1997-12-19', budget: 200e6, rev: 2264e6, s: 'A young couple from different classes fall in love aboard the doomed ocean liner.' }],
  ['avatar', 'Avatar', 2009, 162, 'Science Fiction|Adventure|Action', 'James Cameron', 'Sam Worthington|Zoe Saldana|Sigourney Weaver', { c: 'US', score: 7.6, date: '2009-12-18', budget: 237e6, rev: 2923e6, s: 'A paraplegic marine is sent to the moon Pandora and finds himself torn between two worlds.' }],
  ['jurassic-park', 'Jurassic Park', 1993, 127, 'Adventure|Science Fiction', 'Steven Spielberg', 'Sam Neill|Laura Dern|Jeff Goldblum|Richard Attenborough', { c: 'US', score: 8.2, date: '1993-06-11', budget: 63e6, rev: 1033e6, s: 'A theme park of cloned dinosaurs descends into chaos.' }],
  ['jaws', 'Jaws', 1975, 124, 'Thriller|Adventure', 'Steven Spielberg', 'Roy Scheider|Robert Shaw|Richard Dreyfuss', { c: 'US', score: 8.1, date: '1975-06-20', budget: 9e6, rev: 476e6, s: 'A police chief, a marine biologist and a fisherman hunt a great white shark terrorising a beach town.' }],
  ['raiders-of-the-lost-ark', 'Raiders of the Lost Ark', 1981, 115, 'Adventure|Action', 'Steven Spielberg', 'Harrison Ford|Karen Allen|Paul Freeman', { c: 'US', col: 'indiana-jones', ord: 1, score: 7.9, date: '1981-06-12', s: 'Archaeologist Indiana Jones races the Nazis to find the Ark of the Covenant.' }],
  ['indiana-jones-and-the-last-crusade', 'Indiana Jones and the Last Crusade', 1989, 127, 'Adventure|Action', 'Steven Spielberg', 'Harrison Ford|Sean Connery|Denholm Elliott', { c: 'US', col: 'indiana-jones', ord: 2, score: 7.6, s: 'Indiana Jones searches for the Holy Grail and his missing father.' }],
  ['schindlers-list', 'Schindler\'s List', 1993, 195, 'Drama|History|War', 'Steven Spielberg', 'Liam Neeson|Ben Kingsley|Ralph Fiennes', { c: 'US', score: 8.6, date: '1993-12-15', s: 'A businessman saves over a thousand Jewish people from the Holocaust.' }],
  ['et-the-extra-terrestrial', 'E.T. the Extra-Terrestrial', 1982, 115, 'Science Fiction|Family|Adventure', 'Steven Spielberg', 'Henry Thomas|Drew Barrymore|Dee Wallace', { c: 'US', score: 7.6, date: '1982-06-11', s: 'A lonely boy befriends a stranded alien and helps him get home.' }],
  ['saving-private-ryan', 'Saving Private Ryan', 1998, 169, 'War|Drama', 'Steven Spielberg', 'Tom Hanks|Matt Damon|Tom Sizemore', { c: 'US', score: 8.2, s: 'Soldiers venture behind enemy lines to bring one man home after D-Day.' }],
  ['star-wars-a-new-hope', 'Star Wars: Episode IV – A New Hope', 1977, 121, 'Science Fiction|Adventure|Action', 'George Lucas', 'Mark Hamill|Harrison Ford|Carrie Fisher|Alec Guinness', { c: 'US', col: 'star-wars', ord: 4, story: 4, score: 8.2, date: '1977-05-25', budget: 11e6, rev: 775e6, s: 'A farm boy joins a rebellion against a galactic empire and its planet-destroying weapon.' }],
  ['the-empire-strikes-back', 'The Empire Strikes Back', 1980, 124, 'Science Fiction|Adventure|Action', 'Irvin Kershner', 'Mark Hamill|Harrison Ford|Carrie Fisher|Billy Dee Williams', { c: 'US', col: 'star-wars', ord: 5, story: 5, score: 8.4, date: '1980-05-21', s: 'The Empire strikes back at the Rebel Alliance while Luke trains with Yoda.' }],
  ['return-of-the-jedi', 'Return of the Jedi', 1983, 131, 'Science Fiction|Adventure|Action', 'Richard Marquand', 'Mark Hamill|Harrison Ford|Carrie Fisher', { c: 'US', col: 'star-wars', ord: 6, story: 6, score: 8.0, date: '1983-05-25', s: 'The Rebels launch a final assault on the second Death Star.' }],
  ['star-wars-the-phantom-menace', 'Star Wars: Episode I – The Phantom Menace', 1999, 136, 'Science Fiction|Adventure|Action', 'George Lucas', 'Liam Neeson|Ewan McGregor|Natalie Portman', { c: 'US', col: 'star-wars', ord: 1, story: 1, score: 6.5, date: '1999-05-19', s: 'Two Jedi discover a young boy on a desert planet while a trade dispute escalates.' }],
  ['rogue-one', 'Rogue One: A Star Wars Story', 2016, 133, 'Science Fiction|Adventure|Action', 'Gareth Edwards', 'Felicity Jones|Diego Luna|Ben Mendelsohn|Mads Mikkelsen', { c: 'US', col: 'star-wars', ord: 7, story: 3.5, score: 7.5, s: 'Rebels set out to steal the plans for the Death Star.' }],
  ['the-fellowship-of-the-ring', 'The Lord of the Rings: The Fellowship of the Ring', 2001, 178, 'Fantasy|Adventure|Action', 'Peter Jackson', 'Elijah Wood|Ian McKellen|Viggo Mortensen|Sean Astin|Cate Blanchett', { c: 'NZ', col: 'middle-earth', ord: 2, story: 2, score: 8.4, date: '2001-12-19', s: 'A hobbit and eight companions set out to destroy the One Ring.' }],
  ['the-two-towers', 'The Lord of the Rings: The Two Towers', 2002, 179, 'Fantasy|Adventure|Action', 'Peter Jackson', 'Elijah Wood|Ian McKellen|Viggo Mortensen|Sean Astin', { c: 'NZ', col: 'middle-earth', ord: 3, story: 3, score: 8.4, date: '2002-12-18', s: 'The Fellowship is broken as Frodo and Sam journey towards Mordor.' }],
  ['the-return-of-the-king', 'The Lord of the Rings: The Return of the King', 2003, 201, 'Fantasy|Adventure|Action', 'Peter Jackson', 'Elijah Wood|Ian McKellen|Viggo Mortensen|Sean Astin', { c: 'NZ', col: 'middle-earth', ord: 4, story: 4, score: 8.5, date: '2003-12-17', s: 'The final battle for Middle-earth begins as Frodo nears Mount Doom.' }],
  ['the-hobbit-an-unexpected-journey', 'The Hobbit: An Unexpected Journey', 2012, 169, 'Fantasy|Adventure', 'Peter Jackson', 'Martin Freeman|Ian McKellen|Richard Armitage', { c: 'NZ', col: 'middle-earth', ord: 1, story: 1, score: 7.3, s: 'Bilbo Baggins joins a company of dwarves to reclaim their mountain home.' }],
  ['back-to-the-future', 'Back to the Future', 1985, 116, 'Adventure|Comedy|Science Fiction', 'Robert Zemeckis', 'Michael J. Fox|Christopher Lloyd|Lea Thompson', { c: 'US', col: 'bttf', ord: 1, score: 8.3, date: '1985-07-03', s: 'A teenager is accidentally sent back to 1955 in a time-travelling DeLorean.' }],
  ['back-to-the-future-part-ii', 'Back to the Future Part II', 1989, 108, 'Adventure|Comedy|Science Fiction', 'Robert Zemeckis', 'Michael J. Fox|Christopher Lloyd|Lea Thompson', { c: 'US', col: 'bttf', ord: 2, score: 7.8, s: 'Marty and Doc travel to 2015 and a dark alternate 1985.' }],
  ['back-to-the-future-part-iii', 'Back to the Future Part III', 1990, 118, 'Adventure|Comedy|Science Fiction|Western', 'Robert Zemeckis', 'Michael J. Fox|Christopher Lloyd|Mary Steenburgen', { c: 'US', col: 'bttf', ord: 3, score: 7.4, s: 'Marty travels to the Old West to rescue Doc from 1885.' }],
  ['forrest-gump', 'Forrest Gump', 1994, 142, 'Drama|Romance|Comedy', 'Robert Zemeckis', 'Tom Hanks|Robin Wright|Gary Sinise', { c: 'US', score: 8.5, date: '1994-07-06', s: 'A kind-hearted man unwittingly witnesses and influences decades of American history.' }],
  ['the-matrix', 'The Matrix', 1999, 136, 'Science Fiction|Action', 'Lana Wachowski|Lilly Wachowski', 'Keanu Reeves|Laurence Fishburne|Carrie-Anne Moss|Hugo Weaving', { c: 'US', col: 'matrix', ord: 1, score: 8.2, date: '1999-03-31', s: 'A hacker discovers reality is a simulation and joins a rebellion against its machine rulers.' }],
  ['the-matrix-reloaded', 'The Matrix Reloaded', 2003, 138, 'Science Fiction|Action', 'Lana Wachowski|Lilly Wachowski', 'Keanu Reeves|Laurence Fishburne|Carrie-Anne Moss|Hugo Weaving', { c: 'US', col: 'matrix', ord: 2, score: 7.0, s: 'Neo and his allies race to stop the machines from destroying Zion.' }],
  ['toy-story', 'Toy Story', 1995, 81, 'Animation|Family|Comedy', 'John Lasseter', 'Tom Hanks|Tim Allen|Don Rickles', { c: 'US', col: 'toy-story', ord: 1, score: 8.0, date: '1995-11-22', budget: 30e6, rev: 394e6, s: 'A cowboy doll is threatened when a new space-ranger toy arrives.' }],
  ['toy-story-2', 'Toy Story 2', 1999, 92, 'Animation|Family|Comedy', 'John Lasseter', 'Tom Hanks|Tim Allen|Joan Cusack', { c: 'US', col: 'toy-story', ord: 2, score: 7.6, s: 'Woody is stolen by a toy collector and his friends mount a rescue.' }],
  ['toy-story-3', 'Toy Story 3', 2010, 103, 'Animation|Family|Comedy', 'Lee Unkrich', 'Tom Hanks|Tim Allen|Joan Cusack', { c: 'US', col: 'toy-story', ord: 3, score: 7.8, s: 'The toys end up in a daycare as Andy leaves for college.' }],
  ['finding-nemo', 'Finding Nemo', 2003, 100, 'Animation|Family|Adventure', 'Andrew Stanton', 'Albert Brooks|Ellen DeGeneres', { c: 'US', score: 7.8, s: 'A timid clownfish crosses the ocean to find his captured son.' }],
  ['wall-e', 'WALL·E', 2008, 98, 'Animation|Science Fiction|Family', 'Andrew Stanton', 'Ben Burtt|Elissa Knight', { c: 'US', score: 8.0, s: 'A lonely waste-collecting robot follows a probe into space and the fate of humanity.' }],
  ['up', 'Up', 2009, 96, 'Animation|Adventure|Family', 'Pete Docter', 'Ed Asner|Christopher Plummer', { c: 'US', score: 8.0, s: 'An elderly widower ties balloons to his house and flies to South America.' }],
  ['inside-out', 'Inside Out', 2015, 95, 'Animation|Family|Comedy', 'Pete Docter', 'Amy Poehler|Phyllis Smith', { c: 'US', score: 7.9, s: 'The emotions inside a girl\'s mind struggle as her family moves city.' }],
  ['mad-max', 'Mad Max', 1979, 88, 'Action|Science Fiction|Thriller', 'George Miller', 'Mel Gibson|Joanne Samuel', { c: 'AU', col: 'mad-max', ord: 1, score: 6.9, date: '1979-04-12', s: 'A highway patrolman seeks vengeance against a motorcycle gang.' }],
  ['mad-max-2', 'Mad Max 2 (The Road Warrior)', 1981, 96, 'Action|Science Fiction|Adventure', 'George Miller', 'Mel Gibson', { c: 'AU', col: 'mad-max', ord: 2, score: 7.6, s: 'Max helps a band of settlers defend their fuel supply in the wasteland.' }],
  ['mad-max-fury-road', 'Mad Max: Fury Road', 2015, 120, 'Action|Science Fiction|Adventure', 'George Miller', 'Tom Hardy|Charlize Theron|Nicholas Hoult', { c: 'AU', col: 'mad-max', ord: 3, score: 7.6, date: '2015-05-15', budget: 150e6, rev: 380e6, s: 'Max joins Furiosa in a desperate chase across the desert.' }],
  ['pans-labyrinth', 'Pan\'s Labyrinth', 2006, 118, 'Fantasy|Drama|War', 'Guillermo del Toro', 'Ivana Baquero|Sergi López', { c: 'ES', l: 'es', score: 8.0, s: 'In 1944 Spain a girl discovers a fantastical underground labyrinth.' }],
  ['the-shape-of-water', 'The Shape of Water', 2017, 123, 'Fantasy|Drama|Romance', 'Guillermo del Toro', 'Sally Hawkins|Michael Shannon|Octavia Spencer', { c: 'US', score: 7.3, s: 'A mute cleaner at a research facility falls for a captive amphibious creature.' }],
  ['fight-club', 'Fight Club', 1999, 139, 'Drama|Thriller', 'David Fincher', 'Brad Pitt|Edward Norton|Helena Bonham Carter', { c: 'US', score: 8.4, date: '1999-10-15', s: 'An insomniac office worker forms an underground fight club with a charismatic soap salesman.' }],
  ['se7en', 'Se7en', 1995, 127, 'Crime|Mystery|Thriller', 'David Fincher', 'Brad Pitt|Morgan Freeman|Kevin Spacey', { c: 'US', score: 8.4, s: 'Two detectives hunt a killer who stages murders around the seven deadly sins.' }],
  ['the-social-network', 'The Social Network', 2010, 120, 'Drama', 'David Fincher', 'Jesse Eisenberg|Andrew Garfield|Justin Timberlake', { c: 'US', score: 7.8, s: 'The founding of Facebook and the legal battles that followed.' }],
  ['goodfellas', 'Goodfellas', 1990, 145, 'Crime|Drama', 'Martin Scorsese', 'Ray Liotta|Robert De Niro|Joe Pesci', { c: 'US', score: 8.5, date: '1990-09-21', s: 'The rise and fall of a mob associate over three decades.' }],
  ['taxi-driver', 'Taxi Driver', 1976, 114, 'Crime|Drama', 'Martin Scorsese', 'Robert De Niro|Jodie Foster|Cybill Shepherd', { c: 'US', score: 8.2, s: 'A troubled Vietnam veteran drives a cab through a seedy New York.' }],
  ['the-departed', 'The Departed', 2006, 151, 'Crime|Drama|Thriller', 'Martin Scorsese', 'Leonardo DiCaprio|Matt Damon|Jack Nicholson', { c: 'US', score: 8.2, s: 'An undercover cop and a mole in the police race to expose each other.' }],
  ['lost-in-translation', 'Lost in Translation', 2003, 102, 'Drama|Romance|Comedy', 'Sofia Coppola', 'Bill Murray|Scarlett Johansson', { c: 'US', score: 7.7, s: 'Two lonely Americans form a bond in Tokyo.' }],
  ['eternal-sunshine-of-the-spotless-mind', 'Eternal Sunshine of the Spotless Mind', 2004, 108, 'Drama|Romance|Science Fiction', 'Michel Gondry', 'Jim Carrey|Kate Winslet', { c: 'US', score: 8.1, s: 'A couple undergo a procedure to erase each other from their memories.' }],
  ['amelie', 'Amélie', 2001, 122, 'Comedy|Romance', 'Jean-Pierre Jeunet', 'Audrey Tautou|Mathieu Kassovitz', { c: 'FR', l: 'fr', score: 7.9, s: 'A shy Parisian waitress secretly improves the lives of those around her.' }],
  ['leon-the-professional', 'Léon: The Professional', 1994, 110, 'Crime|Thriller|Drama', 'Luc Besson', 'Jean Reno|Natalie Portman|Gary Oldman', { c: 'FR', l: 'en', score: 8.3, s: 'A hitman reluctantly takes in a young girl whose family has been murdered.' }],
  ['city-of-god', 'City of God', 2002, 130, 'Crime|Drama', 'Fernando Meirelles', 'Alexandre Rodrigues|Leandro Firmino', { c: 'BR', l: 'pt', score: 8.4, s: 'Two boys take different paths in a Rio de Janeiro slum.' }],
  ['amadeus', 'Amadeus', 1984, 160, 'Drama|History|Music', 'Milos Forman', 'F. Murray Abraham|Tom Hulce', { c: 'US', score: 8.3, s: 'Salieri recounts his jealous rivalry with the prodigy Mozart.' }],
  ['apocalypse-now', 'Apocalypse Now', 1979, 147, 'War|Drama', 'Francis Ford Coppola', 'Martin Sheen|Marlon Brando|Robert Duvall', { c: 'US', score: 8.3, s: 'A captain journeys upriver in Vietnam to terminate a renegade colonel.' }],
  ['the-shining', 'The Shining', 1980, 144, 'Horror|Thriller', 'Stanley Kubrick', 'Jack Nicholson|Shelley Duvall', { c: 'GB', score: 8.2, date: '1980-05-23', s: 'A writer and his family are snowed in at an isolated hotel with sinister forces.' }],
  ['2001-a-space-odyssey', '2001: A Space Odyssey', 1968, 149, 'Science Fiction|Mystery', 'Stanley Kubrick', 'Keir Dullea|Gary Lockwood', { c: 'GB', score: 8.1, s: 'A mysterious monolith leads astronauts to Jupiter and a conflict with their computer.' }],
  ['a-clockwork-orange', 'A Clockwork Orange', 1971, 136, 'Science Fiction|Crime|Drama', 'Stanley Kubrick', 'Malcolm McDowell', { c: 'GB', score: 8.1, s: 'A violent delinquent is subjected to experimental behavioural conditioning.' }],
  ['dr-strangelove', 'Dr. Strangelove', 1964, 95, 'Comedy|War', 'Stanley Kubrick', 'Peter Sellers|George C. Scott|Sterling Hayden', { c: 'GB', score: 8.3, s: 'A rogue general triggers a nuclear strike and the politicians scramble to stop it.' }],
  ['get-out', 'Get Out', 2017, 104, 'Horror|Mystery|Thriller', 'Jordan Peele', 'Daniel Kaluuya|Allison Williams|Bradley Whitford', { c: 'US', score: 7.6, date: '2017-02-24', s: 'A young man visits his girlfriend\'s family and uncovers a disturbing secret.' }],
  ['whiplash', 'Whiplash', 2014, 107, 'Drama|Music', 'Damien Chazelle', 'Miles Teller|J.K. Simmons', { c: 'US', score: 8.4, date: '2014-10-10', s: 'A young drummer is pushed to the limit by a ruthless conservatory teacher.' }],
  ['la-la-land', 'La La Land', 2016, 128, 'Comedy|Drama|Romance|Music', 'Damien Chazelle', 'Ryan Gosling|Emma Stone', { c: 'US', score: 7.9, date: '2016-12-09', s: 'A jazz pianist and an aspiring actress fall in love in Los Angeles.' }],
  ['groundhog-day', 'Groundhog Day', 1993, 101, 'Comedy|Fantasy|Romance', 'Harold Ramis', 'Bill Murray|Andie MacDowell', { c: 'US', score: 7.7, s: 'A cynical weatherman relives the same day over and over.' }],
  ['ghostbusters', 'Ghostbusters', 1984, 105, 'Comedy|Fantasy', 'Ivan Reitman', 'Bill Murray|Dan Aykroyd|Sigourney Weaver', { c: 'US', score: 7.8, date: '1984-06-08', s: 'Three parapsychologists start a ghost-catching business in New York.' }],
  ['the-grand-budapest-hotel', 'The Grand Budapest Hotel', 2014, 99, 'Comedy|Drama|Adventure', 'Wes Anderson', 'Ralph Fiennes|Tony Revolori|F. Murray Abraham', { c: 'US', score: 8.0, s: 'A legendary concierge and his lobby boy are caught up in the theft of a priceless painting.' }],
  ['moonrise-kingdom', 'Moonrise Kingdom', 2012, 94, 'Comedy|Drama|Romance', 'Wes Anderson', 'Jared Gilman|Kara Hayward|Bruce Willis|Edward Norton', { c: 'US', score: 7.6, s: 'Two twelve-year-olds run away together on a New England island.' }],
  ['fantastic-mr-fox', 'Fantastic Mr. Fox', 2009, 87, 'Animation|Comedy|Family', 'Wes Anderson', 'George Clooney|Meryl Streep', { c: 'US', score: 7.6, s: 'A fox\'s return to thieving puts his family and community in danger.' }],
  ['some-like-it-hot', 'Some Like It Hot', 1959, 121, 'Comedy|Romance', 'Billy Wilder', 'Marilyn Monroe|Tony Curtis|Jack Lemmon', { c: 'US', score: 8.2, s: 'Two musicians disguise themselves as women to escape the mob.' }],
  ['sunset-boulevard', 'Sunset Boulevard', 1950, 110, 'Drama|Film-Noir', 'Billy Wilder', 'William Holden|Gloria Swanson', { c: 'US', score: 8.3, s: 'A struggling screenwriter becomes entangled with a faded silent-film star.' }],
  ['singin-in-the-rain', 'Singin\' in the Rain', 1952, 103, 'Musical|Comedy|Romance', 'Stanley Donen|Gene Kelly', 'Gene Kelly|Debbie Reynolds|Donald O\'Connor', { c: 'US', score: 8.1, s: 'Hollywood stars weather the arrival of talking pictures.' }],
  ['roman-holiday', 'Roman Holiday', 1953, 118, 'Romance|Comedy|Drama', 'William Wyler', 'Gregory Peck|Audrey Hepburn', { c: 'US', score: 7.9, s: 'A princess slips away from her duties and spends a day in Rome with a reporter.' }],
  ['dune', 'Dune', 2021, 155, 'Science Fiction|Adventure', 'Denis Villeneuve', 'Timothée Chalamet|Rebecca Ferguson|Oscar Isaac|Zendaya|Javier Bardem', { c: 'US', col: 'dune', ord: 1, score: 7.8, date: '2021-10-22', s: 'Paul Atreides travels to the desert planet Arrakis to protect his family\'s future.' }],
  ['dune-part-two', 'Dune: Part Two', 2024, 166, 'Science Fiction|Adventure', 'Denis Villeneuve', 'Timothée Chalamet|Zendaya|Rebecca Ferguson|Javier Bardem', { c: 'US', col: 'dune', ord: 2, score: 8.1, s: 'Paul unites with the Fremen to take revenge on those who destroyed his family.' }],
  ['arrival', 'Arrival', 2016, 116, 'Science Fiction|Drama|Mystery', 'Denis Villeneuve', 'Amy Adams|Jeremy Renner|Forest Whitaker', { c: 'US', score: 7.6, s: 'A linguist is recruited to communicate with alien visitors.' }],
  ['everything-everywhere-all-at-once', 'Everything Everywhere All at Once', 2022, 139, 'Action|Adventure|Science Fiction|Comedy', 'Daniel Kwan|Daniel Scheinert', 'Michelle Yeoh|Stephanie Hsu|Ke Huy Quan|Jamie Lee Curtis', { c: 'US', score: 7.8, s: 'A laundromat owner is pulled into a multiverse conflict to save everything.' }],
  ['spider-man-into-the-spider-verse', 'Spider-Man: Into the Spider-Verse', 2018, 117, 'Animation|Action|Adventure', 'Bob Persichetti|Peter Ramsey|Rodney Rothman', 'Shameik Moore|Jake Johnson|Hailee Steinfeld', { c: 'US', score: 8.4, s: 'Miles Morales meets Spider-People from other dimensions.' }],
  ['hunt-for-the-wilderpeople', 'Hunt for the Wilderpeople', 2016, 101, 'Adventure|Comedy|Drama', 'Taika Waititi', 'Julian Dennison|Sam Neill', { c: 'NZ', score: 7.8, s: 'A rebellious city kid and his grumpy foster uncle become fugitives in the New Zealand bush.' }],
  ['boy', 'Boy', 2010, 87, 'Comedy|Drama', 'Taika Waititi', 'James Rolleston|Taika Waititi', { c: 'NZ', score: 7.0, s: 'An eleven-year-old on the East Coast idolises his absent father.' }],
  ['jojo-rabbit', 'Jojo Rabbit', 2019, 108, 'Comedy|Drama|War', 'Taika Waititi', 'Roman Griffin Davis|Scarlett Johansson|Taika Waititi', { c: 'NZ', l: 'en', score: 7.9, s: 'A lonely German boy discovers his mother is hiding a Jewish girl.' }],
  ['once-were-warriors', 'Once Were Warriors', 1994, 102, 'Drama|Crime', 'Lee Tamahori', 'Rena Owen|Temuera Morrison', { c: 'NZ', score: 7.8, s: 'A Māori family in urban Auckland is torn apart by domestic violence.' }],
  ['heavenly-creatures', 'Heavenly Creatures', 1994, 99, 'Drama|Crime', 'Peter Jackson', 'Melanie Lynskey|Kate Winslet', { c: 'NZ', score: 7.3, s: 'Two teenage girls form an obsessive friendship that leads to murder.' }],
  ['the-piano', 'The Piano', 1993, 121, 'Drama|Romance', 'Jane Campion', 'Holly Hunter|Harvey Keitel|Sam Neill|Anna Paquin', { c: 'NZ', score: 7.4, s: 'A mute pianist is sent to 1850s New Zealand for an arranged marriage.' }],
  ['what-we-do-in-the-shadows', 'What We Do in the Shadows', 2014, 86, 'Comedy|Horror', 'Jemaine Clement|Taika Waititi', 'Jemaine Clement|Taika Waititi|Jonathan Brugh', { c: 'NZ', score: 7.6, s: 'A mockumentary following vampire flatmates in Wellington.' }],
  ['man-on-wire', 'Man on Wire', 2008, 94, 'Documentary|History', 'James Marsh', 'Philippe Petit', { c: 'GB', score: 7.7, s: 'Philippe Petit\'s 1974 wire walk between the Twin Towers.' }],
  ['free-solo', 'Free Solo', 2018, 100, 'Documentary|Adventure|Sport', 'Jimmy Chin|Elizabeth Chai Vasarhelyi', 'Alex Honnold', { c: 'US', score: 8.0, s: 'Alex Honnold attempts to climb El Capitan without ropes.' }],
  ['senna', 'Senna', 2010, 106, 'Documentary|History|Sport', 'Asif Kapadia', 'Ayrton Senna', { c: 'GB', score: 8.3, s: 'The life and career of Formula One driver Ayrton Senna.' }],
  ['hoop-dreams', 'Hoop Dreams', 1994, 171, 'Documentary|Sport|Drama', 'Steve James', 'William Gates|Arthur Agee', { c: 'US', score: 8.3, s: 'Two Chicago teenagers pursue basketball careers over five years.' }],
  ['grizzly-man', 'Grizzly Man', 2005, 103, 'Documentary|Adventure', 'Werner Herzog', 'Timothy Treadwell|Werner Herzog', { c: 'US', score: 7.8, s: 'Herzog examines the life and death of a self-styled protector of Alaskan bears.' }],
  ['my-octopus-teacher', 'My Octopus Teacher', 2020, 85, 'Documentary|Family', 'Pippa Ehrlich|James Reed', 'Craig Foster', { c: 'ZA', score: 7.7, s: 'A filmmaker forms a bond with a wild octopus in a South African kelp forest.' }],
];

export const DEMO_COLLECTIONS: Collection[] = [
  { id: 'godfather', name: 'The Godfather Trilogy' },
  { id: 'dark-knight', name: 'The Dark Knight Trilogy' },
  { id: 'star-wars', name: 'Star Wars', universe: 'Star Wars', storyOrderNote: 'Chronological order follows the in-universe episode numbering; Rogue One sits between Episodes III and IV (shown here as 3.5).' },
  { id: 'middle-earth', name: 'Middle-earth', universe: 'Middle-earth', storyOrderNote: 'The Hobbit is set sixty years before The Lord of the Rings, so story order differs from release order.' },
  { id: 'bttf', name: 'Back to the Future' },
  { id: 'toy-story', name: 'Toy Story' },
  { id: 'matrix', name: 'The Matrix' },
  { id: 'alien', name: 'Alien' },
  { id: 'terminator', name: 'Terminator' },
  { id: 'mad-max', name: 'Mad Max' },
  { id: 'indiana-jones', name: 'Indiana Jones' },
  { id: 'blade-runner', name: 'Blade Runner' },
  { id: 'dune', name: 'Dune' },
];

const BUILT: Title[] = ROWS.map(([id, title, year, runtime, genres, directors, cast, x]) => ({
  id: `demo:${id}`,
  kind: 'movie',
  title,
  year,
  releaseDate: x.date,
  overview: x.s,
  genres: genres.split('|'),
  runtime,
  countries: x.c ? [x.c] : [],
  languages: [x.l ?? 'en'],
  directors: directors.split('|').map(credit),
  writers: x.w ? x.w.split('|').map(credit) : [],
  cast: cast.split('|').map(credit),
  companies: [],
  budget: x.budget,
  revenue: x.rev,
  ratings: x.score ? [{ provider: 'demo', score: x.score, scale: 10 }] : [],
  collectionId: x.col,
  collectionOrder: x.ord,
  storyOrder: x.story,
  hue: hueOf(id),
  provenance: { source: 'demo', ids: {} },
}));

/**
 * Release order inside a collection is derived from release year (then entry order) rather than trusted from hand-typed
 * numbers, so it can never disagree with the actual dates. `story` order stays hand-documented.
 */
export const DEMO_FILMS: Title[] = (() => {
  const groups = new Map<string, Title[]>();
  for (const t of BUILT) if (t.collectionId) groups.set(t.collectionId, [...(groups.get(t.collectionId) ?? []), t]);
  const order = new Map<string, number>();
  for (const ts of groups.values()) [...ts].sort((a, b) => (a.year ?? 0) - (b.year ?? 0)).forEach((t, i) => order.set(t.id, i + 1));
  return BUILT.map((t) => (order.has(t.id) ? { ...t, collectionOrder: order.get(t.id) } : t));
})();
