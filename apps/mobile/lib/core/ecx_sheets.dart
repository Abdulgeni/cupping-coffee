import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'ecx.dart';
import 'lot.dart';
import 'lot_outbox.dart';
import 'new_id.dart';

/// ECX sheets that were filled in on this phone.
final class EcxSheets extends LotOutbox<EcxSheet> {
  EcxSheets({required super.api, required super.files, required super.prefix, required super.lots})
    : super(name: 'ecx', valueKey: 'sheet');

  @override
  EcxSheet read(Json json) => EcxSheet.fromJson(json);
  @override
  Json write(EcxSheet value) => value.toJson();

  @override
  ({String method, String path, Json body}) request(
    String id,
    Waiting<EcxSheet> waiting,
    int ago,
  ) => (
    method: 'POST',
    path: '/v1/lots/${Uri.encodeComponent(waiting.lotId)}/ecx',
    body: {'id': id, 'ago': ago, 'sheet': waiting.value.toJson()},
  );

  @override
  bool isIn(LotDetail lot, String id, Waiting<EcxSheet> waiting) =>
      lot.ecx.any((grading) => grading.id == id);

  @override
  Map<int, String> get problems => const {
    403: 'Only judges and admins can work out the ECX grade.',
    404: 'This lot does not exist any more.',
  };

  void add(String lotId, EcxSheet sheet) => put(newId(), lotId, clock.now(), sheet);

  /// The ones that the server does not have. Newest first.
  List<EcxGrading> waitingFor(String lotId) => [
    for (final MapEntry(key: id, value: waiting) in of(lotId))
      EcxGrading(id: id, gradedAt: waiting.at.add(api.ahead), sheet: waiting.value),
  ];

  /// [from] is the sheet that is completed or corrected.
  String _draftKey(String lotId, String? from) => '$prefix:ecx-draft:$lotId:${from ?? 'new'}';

  /// A form that was not saved yet, for when Android closes the app in between.
  EcxDraft? draftOf(String lotId, String? from) {
    final saved = files.read(_draftKey(lotId, from));
    if (saved == null) return null;
    try {
      return EcxDraft(saved.cast<String, String>().map(MapEntry.new));
    } on TypeError {
      return null;
    }
  }

  void keepDraft(String lotId, String? from, EcxDraft draft) =>
      files.write(_draftKey(lotId, from), draft.texts);
  void forgetDraft(String lotId, String? from) => files.delete(_draftKey(lotId, from));
}
