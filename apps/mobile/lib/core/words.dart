import 'package:cupping_protocols/cupping_protocols.dart';

import 'models.dart';
import 'tables.dart';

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
String pdfName(String name, String what) =>
    '${name.replaceAll(RegExp(r'[/\\:*?"<>|]+'), '-')} $what.pdf';

/// The time in Addis Ababa, which has no summer time.
DateTime _inAddis(DateTime time) => time.toUtc().add(const Duration(hours: 3));

String dayOf(DateTime time) {
  final t = _inAddis(time);
  return '${_days[t.weekday - 1]} ${t.day} ${_months[t.month - 1]}';
}

/// Monday 4 January at 09:00
String plannedFor(DateTime time) => '${dayOf(time)} at ${timeOf(time)}';

/// 26 December 2026
String dateOf(DateTime time) {
  final t = _inAddis(time);
  return '${t.day} ${_months[t.month - 1]} ${t.year}';
}

/// 26 December, 22:05
String momentOf(DateTime time) {
  final t = _inAddis(time);
  return '${t.day} ${_months[t.month - 1]}, ${timeOf(time)}';
}

/// A day and a time on the clock of the lab, whatever clock the phone has.
DateTime fromLabTime(DateTime day, int hour, int minute) =>
    DateTime.utc(day.year, day.month, day.day, hour - 3, minute);

/// The time on the clock of the lab, for a date picker.
DateTime labTime(DateTime time) => _inAddis(time);

String timeOf(DateTime time) {
  final t = _inAddis(time);
  String two(int n) => '$n'.padLeft(2, '0');
  return '${two(t.hour)}:${two(t.minute)}';
}

/// By the clock of the lab in Addis Ababa.
String greetingAt(DateTime time) => switch (_inAddis(time).hour) {
  >= 5 && < 12 => 'Good morning',
  >= 12 && < 18 => 'Good afternoon',
  _ => 'Good evening',
};

/// 7,200 and 10.8, the way buyers write them.
String amount(num value) {
  final whole = value.truncate();
  final tenths = ((value - whole) * 10).round();
  if (tenths == 10) return amount(whole + 1);
  final thousands = '$whole'.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');
  return tenths == 0 ? thousands : '$thousands.$tenths';
}

const grades = ['1', '2', '3', '4', '5', 'UG'];
String gradeName(String grade) => grade == 'UG' ? 'Under grade' : 'Grade $grade';

/// The harvest runs from one year into the next.
String harvestName(int year) => '$year/${'${(year + 1) % 100}'.padLeft(2, '0')}';

/// The picking starts around October, so in March it is still the harvest of last year.
int harvestOf(DateTime time) => time.month < 10 ? time.year - 1 : time.year;

String altitudeName(int from, int? to) =>
    '${amount(from)}${to == null || to == from ? '' : ' to ${amount(to)}'} m';

const regions = [
  'Yirgacheffe',
  'Sidama',
  'Guji',
  'Limu',
  'Jimma',
  'Nekemte',
  'Harar',
  'Kaffa',
  'Bench Maji',
  'West Arsi',
];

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
  if (session.locked == 0 && !isDue(session.heldAt, DateTime.now())) return 'Planned';
  if (session.waitsForCodes) {
    return session.isHelper ? 'You put the codes on' : 'Waiting for the codes';
  }
  final left = session.mineLeft ?? 0;
  if (left > 0) return 'You have ${plural(left, 'coffee')} to score';
  if (session.locked == session.expected) {
    return session.isHost ? 'Ready to reveal' : 'Waiting for the reveal';
  }
  return '${session.locked} of ${session.expected} sheets locked';
}
