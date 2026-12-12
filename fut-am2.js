// Modo Treinador v97: convidados sul-americanos novos (só jogam Libertadores e Sul-Americana), para completar os 32 clubes de cada copa.
// Clubes reais (nome, cores, estádio, país); destaques reais com notas/idades estimadas pela casa; o resto do elenco é gerado com nomes do país.
// id, nome, sigla, cor 1, cor 2, estádio, capacidade, reputação, país, destaques
const AM2 = [
  ['dnb', 'Danubio', 'DAN', '#ffffff', '#111111', 'Jardines del Hipódromo', 18000, 62, 'uy', ''],
  ['lvm', 'Liverpool de Montevidéu', 'LVM', '#111111', '#0033a0', 'Belvedere', 10000, 58, 'uy', ''],
  ['dfs', 'Defensor Sporting', 'DEF', '#6a1b9a', '#ffffff', 'Luis Franzini', 18000, 58, 'uy', ''],
  ['mln', 'Millonarios', 'MIL', '#0033a0', '#ffffff', 'El Campín', 36343, 68, 'co', 'Radamel Falcao/CA/72/40'],
  ['tol', 'Deportes Tolima', 'TOL', '#7b0028', '#ffd800', 'Manuel Murillo Toro', 28100, 62, 'co', ''],
  ['isf', 'Independiente Santa Fe', 'ISF', '#e2001a', '#ffffff', 'El Campín', 36343, 60, 'co', ''],
  ['acl', 'América de Cali', 'AME', '#e2001a', '#ffffff', 'Pascual Guerrero', 33130, 62, 'co', ''],
  ['bcm', 'Atlético Bucaramanga', 'BCM', '#ffd800', '#00843d', 'Américo Montanini', 28000, 56, 'co', ''],
  ['ucc', 'Universidad Católica', 'UCA', '#0033a0', '#ffffff', 'San Carlos de Apoquindo', 14118, 62, 'cl', ''],
  ['pls', 'Palestino', 'PAL', '#00843d', '#e2001a', 'Municipal de La Cisterna', 12000, 56, 'cl', ''],
  ['hch', 'Huachipato', 'HCH', '#111111', '#0033a0', 'Huachipato-CAP', 10500, 54, 'cl', ''],
  ['ohg', "O'Higgins", 'OHI', '#5ab2e8', '#ffffff', 'El Teniente', 13849, 54, 'cl', ''],
  ['lbt', 'Libertad', 'LBT', '#111111', '#ffffff', 'Dr. Nicolás Leoz', 10500, 62, 'py', ''],
  ['gua', 'Guaraní', 'GUA', '#ffd800', '#111111', 'Rogelio Livieres', 8500, 56, 'py', ''],
  ['sdm', 'Sol de América', 'SDA', '#e2001a', '#ffffff', 'Luis Alfonso Giagni', 11000, 52, 'py', ''],
  ['eml', 'Emelec', 'EME', '#0033a0', '#ffffff', 'George Capwell', 40000, 58, 'ec', ''],
  ['mcr', 'Macará', 'MCR', '#0033a0', '#ffd800', 'Bellavista', 18000, 54, 'ec', ''],
  ['ucq', 'Universidad Católica (EQU)', 'UCQ', '#ffffff', '#0033a0', 'Olímpico Atahualpa', 35742, 54, 'ec', ''],
  ['spc', 'Sporting Cristal', 'SCR', '#5ab2e8', '#ffffff', 'Alberto Gallardo', 11600, 60, 'pe', ''],
  ['ali', 'Alianza Lima', 'ALI', '#0033a0', '#ffffff', 'Alejandro Villanueva', 35938, 62, 'pe', ''],
  ['mel', 'FBC Melgar', 'MEL', '#e2001a', '#111111', 'Monumental de la UNSA', 40370, 54, 'pe', ''],
  ['tst', 'The Strongest', 'TST', '#ffd800', '#111111', 'Hernando Siles', 41143, 58, 'bo', ''],
  ['aly', 'Always Ready', 'ARD', '#e2001a', '#ffffff', 'Municipal de El Alto', 20000, 52, 'bo', ''],
  ['blm', 'Blooming', 'BLO', '#5ab2e8', '#ffffff', 'Ramón Tahuichi Aguilera', 38000, 52, 'bo', ''],
  ['dtr', 'Deportivo Táchira', 'TAC', '#ffd800', '#111111', 'Pueblo Nuevo', 38755, 52, 've', ''],
  ['mng', 'Monagas', 'MNG', '#ffd800', '#111111', 'Monumental de Maturín', 51796, 50, 've', '']
];
const AM2_CLUBS = AM2.map(c => [c[0], 'am', c[1], c[2], c[3], c[4], c[5], c[6], c[7], 'M: ' + (c[9] || ''), c[8], undefined, 'pad']);
module.exports = { AM2_CLUBS };
