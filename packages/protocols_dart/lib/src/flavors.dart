import 'protocol.dart';

typedef Note = ({String id, String name, String color});
typedef FlavorFamily = ({
  String id,
  String name,
  String color,
  List<Note> notes,
});

/// The flavor words of the lab. An id is saved with scores and never changes.
final class Flavors {
  Flavors.fromJson(List<dynamic> json)
    : families = [
        for (final family in json.cast<Json>())
          (
            id: family['id'] as String,
            name: family['name'] as String,
            color: family['color'] as String,
            notes: [
              for (final note
                  in (family['notes'] as List<dynamic>).cast<Json>())
                (
                  id: note['id'] as String,
                  name: note['name'] as String,
                  color: family['color'] as String,
                ),
            ],
          ),
      ];

  static const maxNotes = 5;
  final List<FlavorFamily> families;

  late final Map<String, Note> _byId = {
    for (final family in families)
      for (final note in family.notes) note.id: note,
  };

  Note? find(String id) => _byId[id];
  List<String> colorsOf(Iterable<String> ids) => [
    for (final id in ids) ?_byId[id]?.color,
  ];
}
