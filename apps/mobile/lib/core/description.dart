import 'package:cupping_protocols/cupping_protocols.dart' show Json, Protocol;

/// How strong each part of a coffee is. It says nothing about how good it is, so it never
/// changes a score. The website has the same rules in `packages/contracts/src/description.ts`,
/// and its `test/description.json` checks both.

const strengthNames = {
  'fragrance': 'Fragrance',
  'aroma': 'Aroma',
  'flavor': 'Flavor',
  'aftertaste': 'Aftertaste',
  'acidity': 'Acidity',
  'sweetness': 'Sweetness',
  'mouthfeel': 'Mouthfeel',
};
const maxStrength = 15;

/// Up to two main tastes, and up to two words for the mouthfeel.
const maxChosen = 2;

const tasteNames = {
  'salty': 'Salty',
  'sour': 'Sour',
  'sweet': 'Sweet',
  'bitter': 'Bitter',
  'umami': 'Umami',
};
const feelNames = {
  'rough': 'Rough',
  'oily': 'Oily',
  'smooth': 'Smooth',
  'drying': 'Mouth-drying',
  'metallic': 'Metallic',
};

/// The three words under the scale. An average can lie between two whole numbers.
String levelOf(num strength) => strength <= 5
    ? 'Low'
    : strength <= 10
    ? 'Medium'
    : 'High';

/// Only a form that rates the same parts can be described next to it.
bool canDescribe(Protocol protocol) =>
    strengthNames.keys.every((id) => protocol.scales.any((scale) => scale.id == id));

/// What one cupper wrote down.
final class Description {
  const Description({this.strengths = const {}, this.tastes = const [], this.feels = const []});

  Description.fromJson(Json json)
    : strengths = (json['strengths'] as Json).cast<String, int>(),
      tastes = (json['tastes'] as List<dynamic>).cast<String>(),
      feels = (json['feels'] as List<dynamic>).cast<String>();

  /// From 0 to 15, by part.
  final Map<String, int> strengths;
  final List<String> tastes;
  final List<String> feels;

  Json toJson() => {'strengths': strengths, 'tastes': tastes, 'feels': feels};

  /// The parts whose strength is still open.
  List<String> get missing => [
    for (final id in strengthNames.keys)
      if (!strengths.containsKey(id)) id,
  ];

  Description rate(String part, int strength) =>
      Description(strengths: {...strengths, part: strength}, tastes: tastes, feels: feels);

  static List<String> _toggled(List<String> chosen, String id) => chosen.contains(id)
      ? [
          for (final one in chosen)
            if (one != id) one,
        ]
      : chosen.length < maxChosen
      ? [...chosen, id]
      : chosen;

  Description toggleTaste(String id) =>
      Description(strengths: strengths, tastes: _toggled(tastes, id), feels: feels);
  Description toggleFeel(String id) =>
      Description(strengths: strengths, tastes: tastes, feels: _toggled(feels, id));
}

/// What several cuppers found together. The server works it out.
final class Described {
  Described.fromJson(Json json)
    : cuppers = json['cuppers'] as int,
      strengths = {
        for (final MapEntry(:key, :value) in (json['strengths'] as Json).entries)
          key: (value as num).toDouble(),
      },
      tastes = _ids(json['tastes']),
      feels = _ids(json['feels']);

  static List<String> _ids(Object? counts) => [
    for (final one in (counts! as List<dynamic>).cast<Json>()) one['id'] as String,
  ];

  final int cuppers;
  final Map<String, double> strengths;

  /// The most chosen first.
  final List<String> tastes;
  final List<String> feels;

  static String _named(Map<String, String> names, List<String> ids) =>
      [for (final id in ids.take(maxChosen)) (names[id] ?? id).toLowerCase()].join(' and ');

  /// Such as "Tastes sweet and sour. Feels smooth."
  String get inWords => [
    if (tastes.isNotEmpty) 'Tastes ${_named(tasteNames, tastes)}.',
    if (feels.isNotEmpty) 'Feels ${_named(feelNames, feels)}.',
  ].join(' ');
}
