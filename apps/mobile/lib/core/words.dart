import 'package:cupping_protocols/cupping_protocols.dart';

import 'models.dart';

const processes = {
  'washed': 'Washed',
  'natural': 'Natural',
  'honey': 'Honey',
  'anaerobic': 'Anaerobic',
  'other': 'Other process',
};
const _days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

String plural(int count, String word) => '$count $word${count == 1 ? '' : 's'}';

String describeCoffee(Identity coffee) => [
  processes[coffee.process] ?? coffee.process,
  coffee.origin,
].where((part) => part.isNotEmpty).join(', ');

/// Without the signs that a file name cannot have, such as the slash in "Lot 1/2".
String reportName(Identity coffee) =>
    '${coffee.name.replaceAll(RegExp(r'[/\\:*?"<>|]+'), '-')} cupping report.pdf';

/// The time in Addis Ababa, which has no summer time.
DateTime _inAddis(DateTime time) => time.toUtc().add(const Duration(hours: 3));

String dayOf(DateTime time) {
  final t = _inAddis(time);
  return '${_days[t.weekday - 1]} ${t.day} ${_months[t.month - 1]}';
}

String timeOf(DateTime time) {
  final t = _inAddis(time);
  String two(int n) => '$n'.padLeft(2, '0');
  return '${two(t.hour)}:${two(t.minute)}';
}

const roles = {
  'cupper': 'Cupper: scores coffees',
  'judge': 'Judge: runs sessions',
  'admin': 'Admin: also manages the team',
};

String capital(String word) => word.isEmpty ? word : word[0].toUpperCase() + word.substring(1);

/// 8 for a scale in whole steps, 7.25 for one in quarters.
String showRating(double value, ScaleSection section) =>
    section.step < 1 ? value.toStringAsFixed(2) : value.toStringAsFixed(0);

String stateOf(SessionSummary session) {
  if (session.isRevealed) return 'Results are ready';
  final left = session.mineLeft ?? 0;
  if (left > 0) return 'You have ${plural(left, 'coffee')} to score';
  if (session.locked == session.expected) {
    return session.isHost ? 'Ready to reveal' : 'Waiting for the reveal';
  }
  return '${session.locked} of ${session.expected} sheets locked';
}
