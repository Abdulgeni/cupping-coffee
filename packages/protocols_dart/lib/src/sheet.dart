import 'protocol.dart';

final class Cup {
  const Cup({this.mark = 'same', this.failed = const []});

  Cup.fromJson(Json json)
    : mark = json['mark'] as String,
      failed = (json['failed'] as List<dynamic>).cast<String>();

  final String mark;
  final List<String> failed;

  Json toJson() => {'mark': mark, 'failed': failed};
}

/// What one cupper records for one coffee.
final class Sheet {
  const Sheet({
    required this.protocolId,
    required this.protocolVersion,
    required this.ratings,
    required this.cups,
    this.defectType,
  });

  Sheet.fromJson(Json json)
    : protocolId = json['protocolId'] as String,
      protocolVersion = json['protocolVersion'] as int,
      ratings = {
        for (final entry in (json['ratings'] as Json).entries)
          entry.key: (entry.value as num).toDouble(),
      },
      cups = [
        for (final cup in json['cups'] as List<dynamic>)
          Cup.fromJson(cup as Json),
      ],
      defectType = json['defectType'] as String?;

  final String protocolId;
  final int protocolVersion;
  final Map<String, double> ratings;
  final List<Cup> cups;
  final String? defectType;

  Json toJson() => {
    'protocolId': protocolId,
    'protocolVersion': protocolVersion,
    'ratings': ratings,
    'cups': [for (final cup in cups) cup.toJson()],
    'defectType': ?defectType,
  };
}
