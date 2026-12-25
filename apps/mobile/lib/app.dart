import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';

import 'core/account.dart';
import 'core/lab.dart';
import 'core/sharing.dart';
import 'screens/sessions.dart';
import 'screens/sign_in.dart';
import 'theme.dart';
import 'widgets/brand.dart';

/// Gives every screen the account, the flavor words and the way to share.
class AppScope extends InheritedWidget {
  const AppScope({
    super.key,
    required this.account,
    required this.flavors,
    required this.sharing,
    required super.child,
  });

  final Account account;
  final Flavors flavors;
  final Sharing sharing;

  static AppScope of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AppScope>()!;

  @override
  bool updateShouldNotify(AppScope old) => account != old.account || flavors != old.flavors;
}

class CuppingApp extends StatefulWidget {
  const CuppingApp({
    super.key,
    required this.account,
    required this.flavors,
    required this.sharing,
  });

  final Account account;
  final Flavors flavors;
  final Sharing sharing;

  @override
  State<CuppingApp> createState() => _CuppingAppState();
}

class _CuppingAppState extends State<CuppingApp> {
  final _navigator = GlobalKey<NavigatorState>();
  late final AppLifecycleListener _life;
  Lab? _lab;

  @override
  void initState() {
    super.initState();
    _lab = widget.account.lab;
    widget.account.addListener(_follow);
    _life = AppLifecycleListener(
      // Android may close the app at any time after this.
      onPause: () => widget.account.lab?.retry(),
      onResume: () => widget.account.lab?.retry(),
    );
  }

  /// Another person, or nobody: the screens of the last one must not stay open.
  void _follow() {
    if (widget.account.lab == _lab) return;
    _lab = widget.account.lab;
    _navigator.currentState?.popUntil((route) => route.isFirst);
  }

  @override
  void dispose() {
    widget.account.removeListener(_follow);
    _life.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppScope(
    account: widget.account,
    flavors: widget.flavors,
    sharing: widget.sharing,
    child: MaterialApp(
      title: 'Addis Exporter',
      theme: buildTheme(),
      debugShowCheckedModeBanner: false,
      navigatorKey: _navigator,
      home: ListenableBuilder(
        listenable: widget.account,
        builder: (context, _) {
          final account = widget.account;
          if (account.isStarting) {
            return const ColoredBox(
              color: Palette.espresso,
              child: Center(child: Logo(size: 96)),
            );
          }
          return switch (account.lab) {
            final lab? => SessionsScreen(key: ObjectKey(lab), lab: lab),
            null => const SignInScreen(),
          };
        },
      ),
    ),
  );
}
