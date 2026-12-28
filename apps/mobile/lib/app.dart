import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';

import 'core/account.dart';
import 'core/lab.dart';
import 'core/link.dart';
import 'core/sharing.dart';
import 'screens/lot.dart';
import 'screens/main.dart';
import 'screens/session.dart';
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

class _CuppingAppState extends State<CuppingApp> with WidgetsBindingObserver {
  final _navigator = GlobalKey<NavigatorState>();
  final _messages = GlobalKey<ScaffoldMessengerState>();
  late final AppLifecycleListener _life;
  Lab? _lab;

  /// A scanned code that waits until somebody is signed in.
  AppLink? _link;

  @override
  void initState() {
    super.initState();
    final binding = WidgetsBinding.instance..addObserver(this);
    _link = AppLink.read(Uri.parse(binding.platformDispatcher.defaultRouteName));
    _lab = widget.account.lab;
    widget.account.addListener(_follow);
    _openLink();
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
    _openLink();
  }

  /// Somebody scanned a code while the app was open. Flutter must not look for a screen
  /// with this name, so the answer is always yes.
  @override
  Future<bool> didPushRouteInformation(RouteInformation routeInformation) async {
    _link = AppLink.read(routeInformation.uri);
    _openLink();
    return true;
  }

  void _openLink() {
    final (link, lab) = (_link, _lab);
    if (link == null || lab == null) return;
    _link = null;
    // The scan is newer than the coffee that was open when Android closed the app.
    lab.forgetPlace();
    if (link is LotLink && !lab.member.maySetTable) {
      return _whenDrawn(
        () => _messages.currentState?.showSnackBar(
          const SnackBar(content: Text('Only judges and admins can open a lot.')),
        ),
      );
    }
    final screen = switch (link) {
      LotLink(:final lotId) => LotScreen(lab: lab, lotId: lotId),
      SessionLink(:final sessionId, :final coffeeId) => SessionScreen(
        lab: lab,
        sessionId: sessionId,
        scoreCoffeeId: coffeeId,
      ),
    };
    _whenDrawn(() {
      if (_lab != lab) return;
      _navigator.currentState
        ?..popUntil((route) => route.isFirst)
        ..push(MaterialPageRoute<void>(builder: (_) => screen));
    });
  }

  void _whenDrawn(VoidCallback act) {
    WidgetsBinding.instance
      ..addPostFrameCallback((_) => act())
      ..ensureVisualUpdate();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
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
      theme: buildTheme().copyWith(navigationBarTheme: navigationTheme),
      debugShowCheckedModeBanner: false,
      navigatorKey: _navigator,
      scaffoldMessengerKey: _messages,
      // A scanned code can start the app. It is opened later, on top of the home screen.
      onGenerateInitialRoutes: (_) => [_home()],
      onGenerateRoute: (_) => _home(),
    ),
  );

  Route<void> _home() => MaterialPageRoute(
    builder: (_) => ListenableBuilder(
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
          final lab? => MainScreen(key: ObjectKey(lab), lab: lab),
          null => const SignInScreen(),
        };
      },
    ),
  );
}
