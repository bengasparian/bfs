"""Historical champions for BFS trivia. Each list was written down and then checked line by line against the
Wikipedia list for that event (December 2026), and the 2025-26 results also against news reports (NBA.com, NHL.com,
ESPN, NPR, the Premier League), before being used. Team names are the names the team played under that season.
Format: year | winner | runner-up [| MVP of the final]."""
# Super Bowl: the NFL season it ended (the game is played the following February) | Roman numeral | winner | loser | MVP
SB = """1980|XV|Oakland Raiders|Philadelphia Eagles|Jim Plunkett
1981|XVI|San Francisco 49ers|Cincinnati Bengals|Joe Montana
1982|XVII|Washington|Miami Dolphins|John Riggins
1983|XVIII|Los Angeles Raiders|Washington|Marcus Allen
1984|XIX|San Francisco 49ers|Miami Dolphins|Joe Montana
1985|XX|Chicago Bears|New England Patriots|Richard Dent
1986|XXI|New York Giants|Denver Broncos|Phil Simms
1987|XXII|Washington|Denver Broncos|Doug Williams
1988|XXIII|San Francisco 49ers|Cincinnati Bengals|Jerry Rice
1989|XXIV|San Francisco 49ers|Denver Broncos|Joe Montana
1990|XXV|New York Giants|Buffalo Bills|Ottis Anderson
1991|XXVI|Washington|Buffalo Bills|Mark Rypien
1992|XXVII|Dallas Cowboys|Buffalo Bills|Troy Aikman
1993|XXVIII|Dallas Cowboys|Buffalo Bills|Emmitt Smith
1994|XXIX|San Francisco 49ers|San Diego Chargers|Steve Young
1995|XXX|Dallas Cowboys|Pittsburgh Steelers|Larry Brown
1996|XXXI|Green Bay Packers|New England Patriots|Desmond Howard
1997|XXXII|Denver Broncos|Green Bay Packers|Terrell Davis
1998|XXXIII|Denver Broncos|Atlanta Falcons|John Elway
1999|XXXIV|St. Louis Rams|Tennessee Titans|Kurt Warner
2000|XXXV|Baltimore Ravens|New York Giants|Ray Lewis
2001|XXXVI|New England Patriots|St. Louis Rams|Tom Brady
2002|XXXVII|Tampa Bay Buccaneers|Oakland Raiders|Dexter Jackson
2003|XXXVIII|New England Patriots|Carolina Panthers|Tom Brady
2004|XXXIX|New England Patriots|Philadelphia Eagles|Deion Branch
2005|XL|Pittsburgh Steelers|Seattle Seahawks|Hines Ward
2006|XLI|Indianapolis Colts|Chicago Bears|Peyton Manning
2007|XLII|New York Giants|New England Patriots|Eli Manning
2008|XLIII|Pittsburgh Steelers|Arizona Cardinals|Santonio Holmes
2009|XLIV|New Orleans Saints|Indianapolis Colts|Drew Brees
2010|XLV|Green Bay Packers|Pittsburgh Steelers|Aaron Rodgers
2011|XLVI|New York Giants|New England Patriots|Eli Manning
2012|XLVII|Baltimore Ravens|San Francisco 49ers|Joe Flacco
2013|XLVIII|Seattle Seahawks|Denver Broncos|Malcolm Smith
2014|XLIX|New England Patriots|Seattle Seahawks|Tom Brady
2015|50|Denver Broncos|Carolina Panthers|Von Miller
2016|LI|New England Patriots|Atlanta Falcons|Tom Brady
2017|LII|Philadelphia Eagles|New England Patriots|Nick Foles
2018|LIII|New England Patriots|Los Angeles Rams|Julian Edelman
2019|LIV|Kansas City Chiefs|San Francisco 49ers|Patrick Mahomes
2020|LV|Tampa Bay Buccaneers|Kansas City Chiefs|Tom Brady
2021|LVI|Los Angeles Rams|Cincinnati Bengals|Cooper Kupp
2022|LVII|Kansas City Chiefs|Philadelphia Eagles|Patrick Mahomes
2023|LVIII|Kansas City Chiefs|San Francisco 49ers|Patrick Mahomes
2024|LIX|Philadelphia Eagles|Kansas City Chiefs|Jalen Hurts
2025|LX|Seattle Seahawks|New England Patriots|Kenneth Walker III"""
# NBA Finals: the year the season ended | champion | runner-up | Finals MVP
NBA = """1980|Los Angeles Lakers|Philadelphia 76ers|Magic Johnson
1981|Boston Celtics|Houston Rockets|Cedric Maxwell
1982|Los Angeles Lakers|Philadelphia 76ers|Magic Johnson
1983|Philadelphia 76ers|Los Angeles Lakers|Moses Malone
1984|Boston Celtics|Los Angeles Lakers|Larry Bird
1985|Los Angeles Lakers|Boston Celtics|Kareem Abdul-Jabbar
1986|Boston Celtics|Houston Rockets|Larry Bird
1987|Los Angeles Lakers|Boston Celtics|Magic Johnson
1988|Los Angeles Lakers|Detroit Pistons|James Worthy
1989|Detroit Pistons|Los Angeles Lakers|Joe Dumars
1990|Detroit Pistons|Portland Trail Blazers|Isiah Thomas
1991|Chicago Bulls|Los Angeles Lakers|Michael Jordan
1992|Chicago Bulls|Portland Trail Blazers|Michael Jordan
1993|Chicago Bulls|Phoenix Suns|Michael Jordan
1994|Houston Rockets|New York Knicks|Hakeem Olajuwon
1995|Houston Rockets|Orlando Magic|Hakeem Olajuwon
1996|Chicago Bulls|Seattle SuperSonics|Michael Jordan
1997|Chicago Bulls|Utah Jazz|Michael Jordan
1998|Chicago Bulls|Utah Jazz|Michael Jordan
1999|San Antonio Spurs|New York Knicks|Tim Duncan
2000|Los Angeles Lakers|Indiana Pacers|Shaquille O'Neal
2001|Los Angeles Lakers|Philadelphia 76ers|Shaquille O'Neal
2002|Los Angeles Lakers|New Jersey Nets|Shaquille O'Neal
2003|San Antonio Spurs|New Jersey Nets|Tim Duncan
2004|Detroit Pistons|Los Angeles Lakers|Chauncey Billups
2005|San Antonio Spurs|Detroit Pistons|Tim Duncan
2006|Miami Heat|Dallas Mavericks|Dwyane Wade
2007|San Antonio Spurs|Cleveland Cavaliers|Tony Parker
2008|Boston Celtics|Los Angeles Lakers|Paul Pierce
2009|Los Angeles Lakers|Orlando Magic|Kobe Bryant
2010|Los Angeles Lakers|Boston Celtics|Kobe Bryant
2011|Dallas Mavericks|Miami Heat|Dirk Nowitzki
2012|Miami Heat|Oklahoma City Thunder|LeBron James
2013|Miami Heat|San Antonio Spurs|LeBron James
2014|San Antonio Spurs|Miami Heat|Kawhi Leonard
2015|Golden State Warriors|Cleveland Cavaliers|Andre Iguodala
2016|Cleveland Cavaliers|Golden State Warriors|LeBron James
2017|Golden State Warriors|Cleveland Cavaliers|Kevin Durant
2018|Golden State Warriors|Cleveland Cavaliers|Kevin Durant
2019|Toronto Raptors|Golden State Warriors|Kawhi Leonard
2020|Los Angeles Lakers|Miami Heat|LeBron James
2021|Milwaukee Bucks|Phoenix Suns|Giannis Antetokounmpo
2022|Golden State Warriors|Boston Celtics|Stephen Curry
2023|Denver Nuggets|Miami Heat|Nikola Jokić
2024|Boston Celtics|Dallas Mavericks|Jaylen Brown
2025|Oklahoma City Thunder|Indiana Pacers|Shai Gilgeous-Alexander
2026|New York Knicks|San Antonio Spurs|Jalen Brunson"""
# World Series: year | champion | runner-up | World Series MVP ('' where it was shared, or not confirmed here)
WS = """1980|Philadelphia Phillies|Kansas City Royals|Mike Schmidt
1981|Los Angeles Dodgers|New York Yankees|
1982|St. Louis Cardinals|Milwaukee Brewers|Darrell Porter
1983|Baltimore Orioles|Philadelphia Phillies|Rick Dempsey
1984|Detroit Tigers|San Diego Padres|Alan Trammell
1985|Kansas City Royals|St. Louis Cardinals|Bret Saberhagen
1986|New York Mets|Boston Red Sox|Ray Knight
1987|Minnesota Twins|St. Louis Cardinals|Frank Viola
1988|Los Angeles Dodgers|Oakland Athletics|Orel Hershiser
1989|Oakland Athletics|San Francisco Giants|Dave Stewart
1990|Cincinnati Reds|Oakland Athletics|José Rijo
1991|Minnesota Twins|Atlanta Braves|Jack Morris
1992|Toronto Blue Jays|Atlanta Braves|Pat Borders
1993|Toronto Blue Jays|Philadelphia Phillies|Paul Molitor
1995|Atlanta Braves|Cleveland Indians|Tom Glavine
1996|New York Yankees|Atlanta Braves|John Wetteland
1997|Florida Marlins|Cleveland Indians|Liván Hernández
1998|New York Yankees|San Diego Padres|Scott Brosius
1999|New York Yankees|Atlanta Braves|Mariano Rivera
2000|New York Yankees|New York Mets|Derek Jeter
2001|Arizona Diamondbacks|New York Yankees|
2002|Anaheim Angels|San Francisco Giants|Troy Glaus
2003|Florida Marlins|New York Yankees|Josh Beckett
2004|Boston Red Sox|St. Louis Cardinals|Manny Ramirez
2005|Chicago White Sox|Houston Astros|Jermaine Dye
2006|St. Louis Cardinals|Detroit Tigers|David Eckstein
2007|Boston Red Sox|Colorado Rockies|Mike Lowell
2008|Philadelphia Phillies|Tampa Bay Rays|Cole Hamels
2009|New York Yankees|Philadelphia Phillies|Hideki Matsui
2010|San Francisco Giants|Texas Rangers|Edgar Rentería
2011|St. Louis Cardinals|Texas Rangers|David Freese
2012|San Francisco Giants|Detroit Tigers|Pablo Sandoval
2013|Boston Red Sox|St. Louis Cardinals|David Ortiz
2014|San Francisco Giants|Kansas City Royals|Madison Bumgarner
2015|Kansas City Royals|New York Mets|Salvador Pérez
2016|Chicago Cubs|Cleveland Indians|Ben Zobrist
2017|Houston Astros|Los Angeles Dodgers|George Springer
2018|Boston Red Sox|Los Angeles Dodgers|Steve Pearce
2019|Washington Nationals|Houston Astros|Stephen Strasburg
2020|Los Angeles Dodgers|Tampa Bay Rays|Corey Seager
2021|Atlanta Braves|Houston Astros|Jorge Soler
2022|Houston Astros|Philadelphia Phillies|Jeremy Peña
2023|Texas Rangers|Arizona Diamondbacks|Corey Seager
2024|Los Angeles Dodgers|New York Yankees|Freddie Freeman
2025|Los Angeles Dodgers|Toronto Blue Jays|Yoshinobu Yamamoto
2026|Milwaukee Brewers|Tampa Bay Rays|"""
# Stanley Cup: the year the season ended | champion | runner-up | Conn Smythe Trophy
SC = """1980|New York Islanders|Philadelphia Flyers|Bryan Trottier
1981|New York Islanders|Minnesota North Stars|Butch Goring
1982|New York Islanders|Vancouver Canucks|Mike Bossy
1983|New York Islanders|Edmonton Oilers|Billy Smith
1984|Edmonton Oilers|New York Islanders|Mark Messier
1985|Edmonton Oilers|Philadelphia Flyers|Wayne Gretzky
1986|Montreal Canadiens|Calgary Flames|Patrick Roy
1987|Edmonton Oilers|Philadelphia Flyers|Ron Hextall
1988|Edmonton Oilers|Boston Bruins|Wayne Gretzky
1989|Calgary Flames|Montreal Canadiens|Al MacInnis
1990|Edmonton Oilers|Boston Bruins|Bill Ranford
1991|Pittsburgh Penguins|Minnesota North Stars|Mario Lemieux
1992|Pittsburgh Penguins|Chicago Blackhawks|Mario Lemieux
1993|Montreal Canadiens|Los Angeles Kings|Patrick Roy
1994|New York Rangers|Vancouver Canucks|Brian Leetch
1995|New Jersey Devils|Detroit Red Wings|Claude Lemieux
1996|Colorado Avalanche|Florida Panthers|Joe Sakic
1997|Detroit Red Wings|Philadelphia Flyers|Mike Vernon
1998|Detroit Red Wings|Washington Capitals|Steve Yzerman
1999|Dallas Stars|Buffalo Sabres|Joe Nieuwendyk
2000|New Jersey Devils|Dallas Stars|Scott Stevens
2001|Colorado Avalanche|New Jersey Devils|Patrick Roy
2002|Detroit Red Wings|Carolina Hurricanes|Nicklas Lidström
2003|New Jersey Devils|Mighty Ducks of Anaheim|Jean-Sébastien Giguère
2004|Tampa Bay Lightning|Calgary Flames|Brad Richards
2006|Carolina Hurricanes|Edmonton Oilers|Cam Ward
2007|Anaheim Ducks|Ottawa Senators|Scott Niedermayer
2008|Detroit Red Wings|Pittsburgh Penguins|Henrik Zetterberg
2009|Pittsburgh Penguins|Detroit Red Wings|Evgeni Malkin
2010|Chicago Blackhawks|Philadelphia Flyers|Jonathan Toews
2011|Boston Bruins|Vancouver Canucks|Tim Thomas
2012|Los Angeles Kings|New Jersey Devils|Jonathan Quick
2013|Chicago Blackhawks|Boston Bruins|Patrick Kane
2014|Los Angeles Kings|New York Rangers|Justin Williams
2015|Chicago Blackhawks|Tampa Bay Lightning|Duncan Keith
2016|Pittsburgh Penguins|San Jose Sharks|Sidney Crosby
2017|Pittsburgh Penguins|Nashville Predators|Sidney Crosby
2018|Washington Capitals|Vegas Golden Knights|Alex Ovechkin
2019|St. Louis Blues|Boston Bruins|Ryan O'Reilly
2020|Tampa Bay Lightning|Dallas Stars|Victor Hedman
2021|Tampa Bay Lightning|Montreal Canadiens|Andrei Vasilevskiy
2022|Colorado Avalanche|Tampa Bay Lightning|Cale Makar
2023|Vegas Golden Knights|Florida Panthers|Jonathan Marchessault
2024|Florida Panthers|Edmonton Oilers|Connor McDavid
2025|Florida Panthers|Edmonton Oilers|Sam Bennett
2026|Carolina Hurricanes|Vegas Golden Knights|Jordan Staal"""
# FIFA World Cup: year | champion | runner-up | host
WC = """1930|Uruguay|Argentina|Uruguay
1934|Italy|Czechoslovakia|Italy
1938|Italy|Hungary|France
1950|Uruguay|Brazil|Brazil
1954|West Germany|Hungary|Switzerland
1958|Brazil|Sweden|Sweden
1962|Brazil|Czechoslovakia|Chile
1966|England|West Germany|England
1970|Brazil|Italy|Mexico
1974|West Germany|Netherlands|West Germany
1978|Argentina|Netherlands|Argentina
1982|Italy|West Germany|Spain
1986|Argentina|West Germany|Mexico
1990|West Germany|Argentina|Italy
1994|Brazil|Italy|United States
1998|France|Brazil|France
2002|Brazil|Germany|South Korea and Japan
2006|Italy|France|Germany
2010|Spain|Netherlands|South Africa
2014|Germany|Argentina|Brazil
2018|France|Croatia|Russia
2022|Argentina|France|Qatar
2026|Spain|Argentina|United States, Canada and Mexico"""
# UEFA Champions League final (the year it was played) | winner | runner-up
UCL = """1993|Marseille|AC Milan
1994|AC Milan|Barcelona
1995|Ajax|AC Milan
1996|Juventus|Ajax
1997|Borussia Dortmund|Juventus
1998|Real Madrid|Juventus
1999|Manchester United|Bayern Munich
2000|Real Madrid|Valencia
2001|Bayern Munich|Valencia
2002|Real Madrid|Bayer Leverkusen
2003|AC Milan|Juventus
2004|Porto|Monaco
2005|Liverpool|AC Milan
2006|Barcelona|Arsenal
2007|AC Milan|Liverpool
2008|Manchester United|Chelsea
2009|Barcelona|Manchester United
2010|Inter Milan|Bayern Munich
2011|Barcelona|Manchester United
2012|Chelsea|Bayern Munich
2013|Bayern Munich|Borussia Dortmund
2014|Real Madrid|Atlético Madrid
2015|Barcelona|Juventus
2016|Real Madrid|Atlético Madrid
2017|Real Madrid|Juventus
2018|Real Madrid|Liverpool
2019|Liverpool|Tottenham Hotspur
2020|Bayern Munich|Paris Saint-Germain
2021|Chelsea|Manchester City
2022|Real Madrid|Liverpool
2023|Manchester City|Inter Milan
2024|Real Madrid|Borussia Dortmund
2025|Paris Saint-Germain|Inter Milan
2026|Paris Saint-Germain|Arsenal"""
# Premier League: the year the season ended | champion
EPL = """1993|Manchester United
1994|Manchester United
1995|Blackburn Rovers
1996|Manchester United
1997|Manchester United
1998|Arsenal
1999|Manchester United
2000|Manchester United
2001|Manchester United
2002|Arsenal
2003|Manchester United
2004|Arsenal
2005|Chelsea
2006|Chelsea
2007|Manchester United
2008|Manchester United
2009|Manchester United
2010|Chelsea
2011|Manchester United
2012|Manchester City
2013|Manchester United
2014|Manchester City
2015|Chelsea
2016|Leicester City
2017|Chelsea
2018|Manchester City
2019|Manchester City
2020|Liverpool
2021|Manchester City
2022|Manchester City
2023|Manchester City
2024|Manchester City
2025|Liverpool
2026|Arsenal"""
# NCAA men's basketball: the year of the Final Four | champion | runner-up (2013's title was later vacated, so it's left out)
NCAAM = """1982|North Carolina|Georgetown
1983|NC State|Houston
1984|Georgetown|Houston
1985|Villanova|Georgetown
1986|Louisville|Duke
1987|Indiana|Syracuse
1988|Kansas|Oklahoma
1989|Michigan|Seton Hall
1990|UNLV|Duke
1991|Duke|Kansas
1992|Duke|Michigan
1993|North Carolina|Michigan
1994|Arkansas|Duke
1995|UCLA|Arkansas
1996|Kentucky|Syracuse
1997|Arizona|Kentucky
1998|Kentucky|Utah
1999|UConn|Duke
2000|Michigan State|Florida
2001|Duke|Arizona
2002|Maryland|Indiana
2003|Syracuse|Kansas
2004|UConn|Georgia Tech
2005|North Carolina|Illinois
2006|Florida|UCLA
2007|Florida|Ohio State
2008|Kansas|Memphis
2009|North Carolina|Michigan State
2010|Duke|Butler
2011|UConn|Butler
2012|Kentucky|Kansas
2014|UConn|Kentucky
2015|Duke|Wisconsin
2016|Villanova|North Carolina
2017|North Carolina|Gonzaga
2018|Villanova|Michigan
2019|Virginia|Texas Tech
2021|Baylor|Gonzaga
2022|Kansas|North Carolina
2023|UConn|San Diego State
2024|UConn|Purdue
2025|Florida|Houston
2026|Michigan|UConn"""
# College football national champions in the BCS and College Football Playoff era, from 2005 (the season) | champion | runner-up
CFB = """2005|Texas|USC
2006|Florida|Ohio State
2007|LSU|Ohio State
2008|Florida|Oklahoma
2009|Alabama|Texas
2010|Auburn|Oregon
2011|Alabama|LSU
2012|Alabama|Notre Dame
2013|Florida State|Auburn
2014|Ohio State|Oregon
2015|Alabama|Clemson
2016|Clemson|Alabama
2017|Alabama|Georgia
2018|Clemson|Alabama
2019|LSU|Clemson
2020|Alabama|Ohio State
2021|Georgia|Alabama
2022|Georgia|TCU
2023|Michigan|Washington
2024|Ohio State|Notre Dame
2025|Indiana|Miami (FL)"""
def table(s): return [l.split("|") for l in s.strip().splitlines()]
