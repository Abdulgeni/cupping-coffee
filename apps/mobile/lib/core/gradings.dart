import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'green.dart';
import 'lot.dart';
import 'lot_outbox.dart';
import 'new_id.dart';

/// Gradings of green beans that were made on this phone.
final class Gradings extends LotOutbox<Green> {
  Gradings({required super.api, required super.files, required super.prefix, required super.lots})
    : super(name: 'gradings', valueKey: 'green');

  @override
  Green read(Json json) => Green.fromJson(json);
  @override
  Json write(Green value) => value.toJson();

  @override
  ({String method, String path, Json body}) request(String id, Waiting<Green> waiting, int ago) => (
    method: 'POST',
    path: '/v1/lots/${Uri.encodeComponent(waiting.lotId)}/gradings',
    body: {'id': id, 'ago': ago, 'green': waiting.value.toJson()},
  );

  @override
  bool isIn(LotDetail lot, String id, Waiting<Green> waiting) =>
      lot.gradings.any((grading) => grading.id == id);

  @override
  Map<int, String> get problems => const {
    403: 'Only judges and admins can grade green beans.',
    404: 'This lot does not exist any more.',
  };

  void add(String lotId, Green green) => put(newId(), lotId, clock.now(), green);

  /// The ones that the server does not have. Newest first.
  List<Grading> waitingFor(String lotId) => [
    for (final MapEntry(key: id, value: waiting) in of(lotId))
      Grading(id: id, gradedAt: waiting.at.add(api.ahead), green: waiting.value),
  ];

  String _draftKey(String lotId, {required bool isCorrection}) =>
      '$prefix:grade-draft:$lotId${isCorrection ? ':correction' : ''}';

  /// A form that was not saved yet, for when Android closes the app in between.
  GreenDraft? draftOf(String lotId, {required bool isCorrection}) {
    final saved = files.read(_draftKey(lotId, isCorrection: isCorrection));
    if (saved == null) return null;
    try {
      return GreenDraft(saved.cast<String, String>().map(MapEntry.new));
    } on TypeError {
      return null;
    }
  }

  void keepDraft(String lotId, GreenDraft draft, {required bool isCorrection}) =>
      files.write(_draftKey(lotId, isCorrection: isCorrection), draft.texts);
  void forgetDraft(String lotId, {required bool isCorrection}) =>
      files.delete(_draftKey(lotId, isCorrection: isCorrection));
}
