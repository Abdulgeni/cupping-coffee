import 'package:cupping_protocols/cupping_protocols.dart' show Json;

/// How the bowls of a table are made.
final class Recipe {
  const Recipe({
    required this.milliliters,
    required this.grams,
    required this.celsius,
    required this.breakAfter,
  });

  Recipe.fromJson(Json json)
    : milliliters = json['milliliters'] as int,
      grams = (json['grams'] as num).toDouble(),
      celsius = json['celsius'] as int,
      breakAfter = json['breakAfter'] as int;

  /// The middle of what the SCA asks for.
  static const standard = Recipe(milliliters: 150, grams: 8.25, celsius: 93, breakAfter: 4);

  /// What one bowl holds when it is full to the rim.
  final int milliliters;

  /// Dry coffee for one bowl.
  final double grams;
  final int celsius;

  /// Minutes from the water to breaking the crust.
  final int breakAfter;

  Json toJson() => {
    'milliliters': milliliters,
    'grams': grams,
    'celsius': celsius,
    'breakAfter': breakAfter,
  };

  @override
  String toString() =>
      '${showGrams(grams)} g of coffee for $milliliters ml of water at $celsius \u00b0C';
}

/// 8.25 g for 150 ml, for a bowl of any size, in steps of 0.05 g.
double gramsFor(int milliliters) => (milliliters * 0.055 * 20).round() / 20;

/// 8.25, 13.2 and 11, without zeros at the end.
String showGrams(double grams) => grams.toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');

/// The liters for all bowls together, rounded up.
String showLiters(int milliliters) =>
    ((milliliters / 100).ceil() / 10).toStringAsFixed(1).replaceFirst('.0', '');

/// A recipe while somebody types it.
final class RecipeDraft {
  RecipeDraft.of(Recipe recipe)
    : milliliters = '${recipe.milliliters}',
      grams = showGrams(recipe.grams),
      celsius = '${recipe.celsius}',
      breakAfter = recipe.breakAfter;

  RecipeDraft.fromJson(Json json)
    : milliliters = json['milliliters'] as String,
      grams = json['grams'] as String,
      celsius = json['celsius'] as String,
      breakAfter = json['breakAfter'] as int;

  String milliliters;
  String grams;
  String celsius;
  int breakAfter;

  int get _milliliters => int.tryParse(milliliters.trim()) ?? 0;
  double get _grams => double.tryParse(grams.trim().replaceFirst(',', '.')) ?? 0;
  int get _celsius => int.tryParse(celsius.trim()) ?? 0;

  /// Another bowl needs another amount of coffee.
  void setBowl(String text) {
    milliliters = text;
    if (_milliliters > 0) grams = showGrams(gramsFor(_milliliters));
  }

  /// What is wrong, in words. Null when it can be used.
  String? get missing {
    if (_milliliters < 100 || _milliliters > 400) return 'A bowl holds 100 to 400 ml.';
    if (_grams < 4 || _grams > 30) return 'Use 4 to 30 g of coffee for each bowl.';
    if (_celsius < 80 || _celsius > 100) return 'The water has 80 to 100 \u00b0C.';
    return null;
  }

  Recipe get recipe =>
      Recipe(milliliters: _milliliters, grams: _grams, celsius: _celsius, breakAfter: breakAfter);

  Json toJson() => {
    'milliliters': milliliters,
    'grams': grams,
    'celsius': celsius,
    'breakAfter': breakAfter,
  };
}
