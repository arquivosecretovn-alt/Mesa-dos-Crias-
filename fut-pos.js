// Modo Treinador: posição de cada jogador (estimativa da casa, pela função mais comum dele).
// Quem não está aqui fica com a posição padrão do grupo do elenco: G → GOL, D → ZAG, M → MC, F → CA.
// GOL goleiro · ZAG zagueiro · LD/LE laterais · VOL volante · MC meio-campo · MEI meia · MD/ME meias pelos lados
// PD/PE pontas · SA segundo atacante · CA centroavante

const LIST = {
  LD: `Jurriën Timber;Ben White;Matty Cash;Aaron Wan-Bissaka;Andrés García;Julián Araujo;Adam Smith;Aaron Hickey;Michael Kayode;Mats Wieffer;Costinha;
    Reece James;Malo Gusto;Marco Palestra;Milan van Ewijk;Kaine Kesler Hayden;Oscar Mingueza;Jake O'Brien;Ainsley Maitland-Niles;Kenny Tete;Timothy Castagne;
    Lewie Coyle;Brooke Norton-Cuffy;Darnell Furlong;Jayden Bogle;James Justin;Jeremie Frimpong;Conor Bradley;Matheus Nunes;Rico Lewis;Diogo Dalot;Noussair Mazraoui;
    Tino Livramento;Amar Dedić;Ola Aina;Daniel Muñoz;Nicolò Savona;Trai Hume;Nordi Mukiele;Thomas Meunier;Pedro Porro;Raoul Bellanova;Davide Zappacosta;
    Emil Holm;Nadir Zortea;Lorenzo De Silvestri;Gabriele Zappa;Ignace Van der Brempt;Ivan Smolcic;Dodô;Niccolò Fortini;João Mário;Stefano Sabelli;Djed Spence;
    Zeki Çelik;Adam Marusic;Manuel Lazzari;Danilo Veiga;Samuele Birindelli;Giovanni Di Lorenzo;Pasquale Mazzocchi;Enrico Delprato;Sascha Britschgi;Devyne Rensch;
    Wesley;Filippo Missori;Marcus Pedersen;Alessandro Zanoli;Thierry Correia;Trent Alexander-Arnold;Denzel Dumfries;Jules Koundé;Xavi Espart;Josip Stanišić;
    Achraf Hakimi;Julian Ryerson;Marc Pubill;Guéla Doué;Lucas Vázquez;Alexander Bah;Alberto Costa;Martim Fernandes;Georgios Vagiannidis;Iván Fresneda;Anton Gaaei;
    Sergiño Dest;Hugo Siquet;Kyriani Sabbe;Killian Sardella;Alistair Johnston;Anthony Ralston;Elias Jelert;Wilfried Singo;Nélson Semedo;Mert Müldür;
    Nnamdi Collins;Elias Baum;Pau Navarro;Alex Freeman;Anthony Oyono`,
  LE: `Riccardo Calafiori;Myles Lewis-Skelly;Ian Maatsen;Matteo Ruggeri;Adrien Truffert;Julio Soler;Rico Henry;El Hadji Malick Diouf;Ferdi Kadioglu;Maxim De Cuyper;
    Jaouen Hadjam;Jorrel Hato;Pep Chavarría;Valentin Barco;Jay Da Silva;Jake Bidwell;Tyrick Mitchell;Ben Chilwell;Vitaliy Mykolenko;Antonee Robinson;Ryan Sessegnon;
    Ryan Giles;Matt Targett;Leif Davis;Gabriel Gudmundsson;Melvin Bard;Milos Kerkez;Kostas Tsimikas;Rayan Aït-Nouri;Nico O'Reilly;Luke Shaw;Patrick Dorgu;Harry Amass;
    Dan Burn;Lewis Hall;Neco Williams;Omar Richards;Luca Netz;Reinildo Mandava;Destiny Udogie;Andy Robertson;Ben Davies;Mitchel Bakker;Juan Miranda;Riyad Idrissi;
    Álex Valle;Fabiano Parisi;Aaron Martin;Mario Mitaj;Federico Dimarco;Carlos Augusto;Juan David Cabal;Andrea Cambiaso;Nuno Tavares;Luca Pellegrini;Alfonso Pedraza;
    Antonino Gallo;Pervis Estupiñán;Davide Bartesaghi;Andrea Carboni;Ricardo Mangas;Mathias Olivera;Leonardo Spinazzola;Emanuele Valeri;Franco Carboni;Angeliño;
    Josh Doig;Cristiano Biraghi;Ricardo Rodriguez;Hassane Kamara;Jordan Zemura;Ridgeciano Haps;Marc Cucurella;Álvaro Carreras;Ferland Mendy;João Cancelo;
    Alejandro Balde;Gerard Martín;Alphonso Davies;Nuno Mendes;Lucas Digne;Ramy Bensebaini;Daniel Svensson;Kauã Prates;Álex Grimaldo;Miguel Gutiérrez;Samuel Dahl;
    Zaidu Sanusi;Francisco Moura;Nuno Santos;Maximiliano Araújo;Owen Wijndal;Caio Henrique;Lucas Rosa;Mauro Júnior;Joaquin Seys;Ludwig Augustinsson;Kieran Tierney;
    Ismail Jakobs;Eren Elmalı;Archie Brown;Jayden Oosterwolde;Ulisses Garcia;Emerson;Nathaniel Brown;Niels Nkounkou;Sergi Cardona;Jérémy Oyono`,
  VOL: `Martín Zubimendi;Amadou Onana;Boubacar Kamara;Lamare Bogarde;Tyler Adams;Lewis Cook;Vitaly Janelt;Mamadou Sangaré;Carlos Baleba;Malick Yalcouyé;Moisés Caicedo;
    Romeo Lavia;Matt Grimes;Frank Onyeka;Cheick Doucouré;Jefferson Lerma;Christian Nørgaard;Sander Berge;Shea Charles;Óscar Zambrano;Lucas Gourna-Douath;Eliot Matazo;
    Azor Matusiwa;Florentino Luís;Ethan Ampadu;Ilia Gruev;Ryan Gravenberch;Wataru Endo;Ayyoub Bouaddi;Manuel Ugarte;Andrey Santos;Nico González;Ibrahim Sangaré;
    Ryan Yates;Noah Sadiki;Rodrigo Bentancur;Archie Gray;Marten de Roon;Nikola Moro;Matteo Prati;Harry Winks;Máximo Perrone;Nicolò Fagioli;Morten Frendrup;
    Hakan Çalhanoğlu;Kristjan Asllani;Manuel Locatelli;Nicolò Rovella;Danilo Cataldi;Reda Belahyane;Mohamed Kaba;Youssouf Fofana;Ardon Jashari;Samuele Ricci;
    Warren Bondo;Pedro Obiang;Stanislav Lobotka;Billy Gilmour;Mandela Keita;Hans Nicolussi Caviglia;Bryan Cristante;Nemanja Matic;Daniel Boloca;Emirhan Ilkhan;
    Jesper Karlström;Alfred Duncan;Aurélien Tchouaméni;Rodri;Marc Bernal;Aleksandar Pavlović;Emre Can;Koke;Johnny Cardoso;Morten Hjulmand;Robert Andrich;
    Enzo Barrenechea;Manu Silva;João Palhinha;Pablo Rosario;Alan Varela;Sofyan Amrabat;Yves Bissouma;Jerdy Schouten;Freddie Potts;Callum McGregor;
    Lucas Torreira;Mario Lemina;İsmail Yüksek;N'Golo Kanté;Geoffrey Kondogbia;Pierre-Emile Højbjerg;Ellyes Skhiri;Pape Gueye;Florian Grillitsch`,
  MEI: `Martin Ødegaard;Emiliano Buendía;Mikkel Damsgaard;Fábio Carvalho;Matt O'Riley;Cole Palmer;Morgan Rogers;Jack Rudoni;Daichi Kamada;Kiernan Dewsbury-Hall;
    Emile Smith Rowe;Josh King;Abdülkadir Ömür;Kieran Dowell;Anis Mehmeti;Julio Enciso;Brenden Aaronson;Florian Wirtz;Phil Foden;Rayan Cherki;Ryan McAidoo;
    Bruno Fernandes;Mason Mount;Jacob Ramsey;Morgan Gibbs-White;James McAtee;Enzo Le Fée;Xavi Simons;James Maddison;Lazar Samardzic;Eljif Elmas;Gianluca Gaetano;
    Jacopo Fazzini;Nico Paz;Martin Baturina;Giovanni Fabbian;Tommaso Baldanzi;Hamed Junior Traorè;Henrikh Mkhitaryan;Teun Koopmeiners;Fabio Miretti;Omri Gandelman;
    Matteo Pessina;Nicolas Galazzi;Andrea Colpani;Kevin De Bruyne;Antonio Vergara;Adrián Bernabé;Lorenzo Pellegrini;Rodrigo Mora;Cristian Volpato;Nikola Vlasic;
    Tino Anjorin;Jurgen Ekkelenkamp;Toni Fernandez;Jude Bellingham;Arda Güler;Brahim Díaz;Fermín López;Dani Olmo;Jamal Musiala;Lennart Karl;Maghnes Akliouche;
    Dro Fernández;Carney Chukwuemeka;Ethan Nwaneri;Konstantinos Karetsas;Lee Kang-in;Jonas Hofmann;Ibrahim Maza;Malik Tillman;Heorhiy Sudakov;Claudio Echeverri;
    Gabri Veiga;Pedro Gonçalves;Rodrigo Zalazar;Julian Brandt;Oscar Gloukh;Oliver Edvardsen;Paul Wanner;Guus Til;Hans Vanaken;Mario Stroeykens;Benjamin Nygren;
    Luke McCowan;Marco Asensio;İrfan Can Kahveci;Angel Gomes;Amine Harit;Farès Chaïbi;Mario Götze;Alberto Moleiro;Romano Schmid`,
  MD: `Luis Henrique;Alexis Saelemaekers;Patrick Ciurria;Marcos Llorente`,
  ME: `Nicola Zalewski;Mikael Egill Ellertsson;Thomas Lemar;Filip Kostić`,
  PD: `Bukayo Saka;Noni Madueke;Max Dowman;Marcus Tavernier;David Brooks;Ben Gannon-Doak;Rayan;Dango Ouattara;Gustavo Nunes;Yankuba Minteh;Femi Azeez;Estêvão;
    Geovany Quenda;Tatsuhiro Sakamoto;Loum Tchaouna;Ismaïla Sarr;Evann Guessand;Darío Osorio;Brennan Johnson;Tyler Dibling;Oscar Bobb;Mohamed Belloumi;Sorba Thomas;
    Fatawu Issahaku;Kasey McAteer;Sindre Walle Egeli;Harry Wilson;Federico Chiesa;Lewis Koumas;Antoine Semenyo;Bryan Mbeumo;Amad Diallo;Anthony Elanga;Jacob Murphy;
    Dan Ndoye;Jocelin Ta Bi;Mohammed Kudus;Dejan Kulusevski;Riccardo Orsolini;Federico Bernardeschi;Mattia Felici;Nicolas Kühn;Assane Diao;Franco Mastantuono;
    Riccardo Sottil;Junior Messias;Lorenzo Venturino;Francisco Conceição;Edon Zhegrova;Nico González;Kerim Alajbegovic;Gustav Isaksen;Matteo Cancellieri;
    Santiago Pierotti;Christian Pulisic;Omari Hutchinson;Samuel Chukwueze;David Neres;Matteo Politano;Pontus Almqvist;Matías Soulé;Domenico Berardi;
    Zakaria Aboukhlal;Nicolò Zaniolo;Rodrygo;Yan Diomande;Lamine Yamal;Roony Bardghji;Serge Gnabry;Michael Olise;Ousmane Dembélé;Désiré Doué;Giuliano Simeone;
    Moussa Diaby;Nathan Tella;Dodi Lukébakio;Gianluca Prestianni;William Gomes;Yann Karamoh;Geny Catamo;Viktor Tsyhankov;Steven Berghuis;Couhaib Driouech;
    Esmir Bajraktarević;Dennis Man;Carlos Forbs;Mamadou Diakhon;Oliver Antman;Yang Hyun-jun;Sebastian Tounekti;James Forrest;Roland Sallai;Leroy Sané;Yunus Akgün;
    Mason Greenwood;Timothy Weah;Ansgar Knauff;Ritsu Dōan;Tajon Buchanan;Ilias Akhomach;Nicolas Pépé;Fares Ghedjemis`,
  PE: `Eberechi Eze;Christos Tzolis;Alejandro Garnacho;Alisson;Ibrahim Mbaye;Justin Kluivert;Amine Adli;Kevin Schade;Keane Lewis-Potter;Jaidon Anthony;Kaoru Mitoma;
    Ibrahim Osman;Pedro Neto;Jamie Gittens;Ephron Mason-Clark;Yann Gboho;Yéremy Pino;Dwight McNeil;Jack Grealish;Tyrique George;Alex Iwobi;Kevin;Mohamed-Ali Cho;
    Jack Clarke;Jaden Philogene;Daizen Maeda;Daniel James;Noah Okafor;Jean-Mattéo Bahoya;Cody Gakpo;Bradley Barcola;Rio Ngumoha;Víctor Muñoz;Jérémy Doku;
    Iliman Ndiaye;Marcus Rashford;Shea Lacey;Harvey Barnes;Bazoumana Touré;Callum Hudson-Odoi;Chemsdine Talbi;Nilson Angulo;Malick Fofana;Romaine Mundle;
    Mathys Tel;Wilson Odobert;Mykhailo Mudryk;Kamaldeen Sulemana;Jonathan Rowe;Nicolò Cambiaghi;Jesper Karlsson;Alieu Fadera;Zito Luvumbo;Ali Jasim;
    Jesús Rodríguez;Jayden Addai;Wilfried Gnonto;Vitinha;Stephan El Shaarawy;Kenan Yildiz;Jérémie Boga;Mattia Zaccagni;Konan N'Dri;Rafael Leão;Keita Baldé;
    Jesper Lindstrom;Noa Lang;Alisson Santos;Jacob Ondrejka;Donyell Malen;Armand Laurienté;Alieu Njie;Idrissa Gueye;John Yeboah;Vinícius Júnior;Raphinha;
    Karim Adeyemi;Anthony Gordon;Luis Díaz;Khvicha Kvaratskhelia;Mika Godts;Álex Baena;Ademola Lookman;Afonso Moreira;Martin Terrier;Eliesse Ben Seghir;
    Jakub Kamiński;Andreas Schjelderup;Pepê;Borja Sainz;Oskar Pietuszewski;Luis Guilherme;Simon Adingra;Ivan Perišić;Ruben van Bommel;Jan Virgili;Marten Winkler;
    Tristan Degreef;Jota;Barış Alper Yılmaz;Kerem Aktürkoğlu;Dorgeles Nene;Igor Paixão;Ayoze Pérez;Alessio Zerbin`,
  SA: `Kai Havertz;Junior Kroupi;Georginio Rutter;João Pedro;Joe Gelhardt;Zian Flemming;Matheus Cunha;Joshua Zirkzee;Arnaud Kalimuendo;Omar Marmoush;
    Charles De Ketelaere;Giacomo Raspadori;Jens Odgaard;Sebastiano Esposito;Daniel Maldini;Albert Gudmundsson;Ange-Yoan Bonny;Boulaye Dia;Tijjani Noslin;
    Christopher Nkunku;Dany Mota;Giovane;Paulo Dybala;Ché Adams;Maximilian Beier;Julián Álvarez;Rafa Silva;Alassane Pléa;Can Uzun;Gerard Moreno;Ferran Torres`
};

const POS_OF = {};
for (const [pp, txt] of Object.entries(LIST)) for (const n of txt.split(';').map(s => s.trim()).filter(Boolean)) POS_OF[n] = pp;
const GROUP = { GOL: 'GOL', ZAG: 'DEF', LD: 'DEF', LE: 'DEF', VOL: 'MEI', MC: 'MEI', MEI: 'MEI', MD: 'MEI', ME: 'MEI', PD: 'ATA', PE: 'ATA', SA: 'ATA', CA: 'ATA' };
const DEF_OF = { G: 'GOL', D: 'ZAG', M: 'MC', F: 'CA', GOL: 'GOL', DEF: 'ZAG', MEI: 'MC', ATA: 'CA' };
// nome (e grupo do elenco, quando não está na lista) → posição
// mesmo nome em dois clubes
const BY_CLUB = { 'Nico González@new': 'VOL', 'Nico González@juv': 'PD', 'Vitinha@psg': 'MC', 'Vitinha@gen': 'PE' };
const posFor = (n, grp, cl) => BY_CLUB[n + '@' + cl] || POS_OF[n] || DEF_OF[grp] || 'MC';

module.exports = { POS_OF, GROUP, posFor };
