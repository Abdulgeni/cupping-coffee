import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart' show mapEquals, listEquals;

import 'lot.dart';
import 'lot_outbox.dart';
import 'new_id.dart';
import 'roast.dart';

/// Roasts of samples that were written down or completed on this phone.
final class Roasts extends LotOutbox<Roast> {
  Roasts({required super.api, required super.files, required super.prefix, required super.lots})
    : super(name: 'roasts', valueKey: 'roast');

  @override
  Roast read(Json json) => Roast.fromJson(json);
  @override
  Json write(Roast value) => value.toJson();

  @override
  ({String method, String path, Json body}) request(String id, Waiting<Roast> waiting, int ago) => (
    method: 'PUT',
    path: '/v1/lots/${Uri.encodeComponent(waiting.lotId)}/roasts/$id',
    body: {'ago': ago, 'roast': waiting.value.toJson()},
  );

  /// A roast can be completed later, so the same id is not enough.
  @override
  bool isIn(LotDetail lot, String id, Waiting<Roast> waiting) => lot.roasts.any(
    (sample) =>
        sample.id == id &&
        _isSame(sample.roast.toJson(), waiting.value.toJson()) &&
        sample.roastedAt.difference(waiting.at.add(api.ahead)).abs() < const Duration(minutes: 2),
  );

  static bool _isSame(Json a, Json b) =>
      listEquals(a['problems'] as List<String>, b['problems'] as List<String>) &&
      mapEquals({...a, 'problems': null}, {...b, 'problems': null});

  @override
  Map<int, String> get problems => const {
    403: 'Only judges and admins can write down a roast.',
    404: 'This lot does not exist any more.',
    423: 'A revealed table used this roast, so it stays as it is.',
  };

  /// Without an [id] it is a new roast.
  void save(String lotId, DateTime roastedAt, Roast roast, {String? id}) =>
      put(id ?? newId(), lotId, roastedAt.subtract(api.ahead), roast);

  /// The server does not have this one, or not its newest words.
  bool isWaiting(String lotId, String id) => of(lotId).any((entry) => entry.key == id);

  /// Whether one of these lots has a roast that is still on its way.
  bool isSending(Iterable<String> lotIds) =>
      lotIds.any((lotId) => of(lotId).any((entry) => entry.value.refusal == null));

  /// Everything that this phone knows about the roasts of a lot, newest first. What waits here
  /// is newer than what the server said about the same roast.
  List<SampleRoast>? allFor(String lotId) {
    final waiting = [
      for (final MapEntry(key: id, value: waiting) in of(lotId))
        SampleRoast(id: id, roastedAt: waiting.at.add(api.ahead), roast: waiting.value),
    ];
    final known = lots.isWaiting(lotId)
        ? const <SampleRoast>[]
        : lots.detail(lotId).value?.roasts ??
              switch (lots.all.where((item) => item.lot.id == lotId).firstOrNull?.roast) {
                final newest? => [newest],
                null => null,
              };
    if (known == null && waiting.isEmpty) return null;
    return [
      ...waiting,
      for (final sample in known ?? const <SampleRoast>[])
        if (!waiting.any((one) => one.id == sample.id)) sample,
    ]..sort((a, b) => b.roastedAt.compareTo(a.roastedAt));
  }

  SampleRoast? newestFor(String lotId) => allFor(lotId)?.firstOrNull;

  String _draftKey(String lotId) => '$prefix:roast-draft:$lotId';

  /// The form and its timer, for when Android closes the app during a roast.
  RoastDraft? draftOf(String lotId) {
    final saved = files.read(_draftKey(lotId));
    if (saved == null) return null;
    try {
      return RoastDraft(saved.cast<String, String>().map(MapEntry.new));
    } on TypeError {
      return null;
    }
  }

  void keepDraft(String lotId, RoastDraft draft) => files.write(_draftKey(lotId), draft.texts);
  void forgetDraft(String lotId) => files.delete(_draftKey(lotId));
}
