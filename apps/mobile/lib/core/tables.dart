/// What kinds of tables there are, with the same rules as `packages/contracts/src/tables.ts`.
/// `tables.json` over there checks both.
enum TableKind {
  blind(
    'blind',
    'Blind',
    'Cuppers see only codes. You know the names, so your own scores do not count.',
  ),
  doubleBlind(
    'double',
    'Double-blind',
    'You put a tag on each sample, and a helper swaps the tags for codes. Nobody can connect '
        'a name to a code, so your scores count too.',
  ),
  open(
    'open',
    'Open',
    'Everybody sees the names. Good for training and for a quick look. The scores do not '
        'count for a lot.',
  );

  const TableKind(this.id, this.title, this.text);

  /// What an older version kept on this phone has no kind. Those tables were all blind.
  factory TableKind.of(Object? id) =>
      values.where((kind) => kind.id == id).firstOrNull ?? TableKind.blind;

  final String id;
  final String title;
  final String text;
}

/// The names of the code styles, by what the server calls them.
const codeStyles = {'digits': '482', 'letters': 'KTR', 'alphabet': 'A, B, C', 'count': '1, 2, 3'};

const categories = {
  'arrival': 'Arrival',
  'offer': 'Offer sample',
  'preshipment': 'Pre-shipment',
  'quality': 'Quality check',
  'training': 'Training',
  'competition': 'Competition',
  'other': 'Other',
};

const _soon = Duration(hours: 12);

/// A table for next week does not wait for anybody today.
bool isDue(DateTime? heldAt, DateTime now) => heldAt == null || heldAt.difference(now) <= _soon;

/// Every code has its own swirl in the bowl, also a code with letters.
int seedOfCode(String code) =>
    int.tryParse(code) ?? code.codeUnits.fold(0, (sum, letter) => sum * 26 + letter - 64);
