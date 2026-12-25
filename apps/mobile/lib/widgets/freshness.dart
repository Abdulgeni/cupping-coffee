import 'package:flutter/material.dart';

import '../core/loader.dart';
import '../core/words.dart';
import 'controls.dart';

/// Says when the screen shows an older copy, and why.
class Freshness extends StatelessWidget {
  const Freshness({super.key, required this.loader, required this.onRetry});

  final Loader<Object> loader;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final savedAt = loader.savedAt;
    final Widget? notice;
    if (loader.isSlow) {
      notice = const Notice('The server is waking up. This can take a minute.');
    } else if (loader.value != null && loader.failure != null && savedAt != null) {
      final isToday = DateTime.now().difference(savedAt) < const Duration(hours: 12);
      final when = isToday ? timeOf(savedAt) : dayOf(savedAt);
      notice = Notice(
        'No connection. This is from $when, and you can keep scoring.',
        action: 'Try again',
        onAction: onRetry,
      );
    } else {
      notice = null;
    }
    return notice == null
        ? const SizedBox.shrink()
        : Padding(padding: const EdgeInsets.only(bottom: 16), child: notice);
  }
}
