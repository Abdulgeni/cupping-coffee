typedef Json = Map<String, dynamic>;

double _number(Object? value) => (value! as num).toDouble();

sealed class Section {
  const Section(this.id, this.label);

  factory Section.fromJson(Json json) {
    final id = json['id'] as String;
    final label = json['label'] as String;
    return switch (json['kind']) {
      'scale' => ScaleSection(
        id,
        label,
        min: _number(json['min']),
        max: _number(json['max']),
        step: _number(json['step']),
      ),
      'cupCheck' => CupCheckSection(
        id,
        label,
        pointsPerCup: _number(json['pointsPerCup']),
      ),
      final kind => throw FormatException('Unknown section kind: $kind'),
    };
  }

  final String id;
  final String label;
}

final class ScaleSection extends Section {
  const ScaleSection(
    super.id,
    super.label, {
    required this.min,
    required this.max,
    required this.step,
  });

  final double min;
  final double max;
  final double step;
}

final class CupCheckSection extends Section {
  const CupCheckSection(super.id, super.label, {required this.pointsPerCup});

  final double pointsPerCup;
}

final class CupMark {
  CupMark.fromJson(Json json)
    : id = json['id'] as String,
      label = json['label'] as String,
      deduct = _number(json['deduct']),
      also = json['also'] as String?,
      alsoUnlessEveryCup = json['alsoUnlessEveryCup'] as bool? ?? false,
      types = (json['types'] as List<dynamic>?)?.cast<String>();

  final String id;
  final String label;
  final double deduct;
  final String? also;
  final bool alsoUnlessEveryCup;
  final List<String>? types;
}

/// A scoring form described as data.
final class Protocol {
  Protocol.fromJson(Json json)
    : id = json['id'] as String,
      version = json['version'] as int,
      name = json['name'] as String,
      cups = json['cups'] as int,
      sections = [
        for (final s in json['sections'] as List<dynamic>)
          Section.fromJson(s as Json),
      ],
      marks = [
        for (final m in json['marks'] as List<dynamic>)
          CupMark.fromJson(m as Json),
      ],
      ratingWords = (json['ratingWords'] as List<dynamic>?)?.cast<String>(),
      weight = _number((json['total'] as Json)['weight']),
      offset = _number((json['total'] as Json)['offset']),
      roundTo = _number((json['total'] as Json)['roundTo']);

  final String id;
  final int version;
  final String name;
  final int cups;
  final List<Section> sections;
  final List<CupMark> marks;

  /// A word for each step of the scale, lowest first.
  final List<String>? ratingWords;
  final double weight;
  final double offset;
  final double roundTo;

  List<ScaleSection> get scales => [...sections.whereType<ScaleSection>()];
  List<CupCheckSection> get checks => [
    ...sections.whereType<CupCheckSection>(),
  ];
}
