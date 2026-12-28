import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/steps.dart' as steps;
import '../theme.dart';
import 'home.dart';
import 'lots.dart';
import 'more.dart';
import 'session.dart';
import 'sessions.dart';

/// The places of the app, with their menu under the thumb. Everything else opens on top.
class MainScreen extends StatefulWidget {
  const MainScreen({super.key, required this.lab});

  final Lab lab;

  @override
  State<MainScreen> createState() => _MainScreenState();
}

enum _Place {
  home('Home', Icons.home_outlined, Icons.home_rounded),
  sessions('Sessions', Icons.coffee_outlined, Icons.coffee_rounded),
  lots('Lots', Icons.inventory_2_outlined, Icons.inventory_2_rounded),
  more('More', Icons.menu_rounded, Icons.menu_rounded);

  const _Place(this.words, this.icon, this.chosenIcon);

  final String words;
  final IconData icon;
  final IconData chosenIcon;
}

class _MainScreenState extends State<MainScreen> {
  _Place _place = _Place.home;

  /// The step that was tapped on the start screen.
  steps.Step? _step;

  /// A place is built when somebody opens it, and then it stays as it was.
  final Set<_Place> _opened = {_Place.home};

  Lab get _lab => widget.lab;
  late final List<_Place> _places = [
    for (final place in _Place.values)
      if (place != _Place.lots || _lab.member.maySetTable) place,
  ];

  @override
  void initState() {
    super.initState();
    _lab.refresh();
    // Android closed the app in the middle of scoring: go back to the same coffee.
    if (_lab.place case final place?) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _show(
            SessionScreen(lab: _lab, sessionId: place.sessionId, scoreCoffeeId: place.coffeeId),
          );
        }
      });
    }
  }

  Future<void> _show(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (!mounted) return;
    // The button for a new session depends on what is kept on the phone.
    setState(() {});
    await _lab.refresh();
  }

  void _go(_Place place, [steps.Step? step]) => setState(() {
    _place = place;
    _step = step;
    _opened.add(place);
  });

  Widget _build(_Place place) => switch (place) {
    _Place.home => HomeScreen(
      lab: _lab,
      show: _show,
      openLots: (step) => _go(_Place.lots, step),
      openSessions: () => _go(_Place.sessions),
    ),
    _Place.sessions => SessionsScreen(lab: _lab, show: _show),
    _Place.lots => LotsScreen(key: ValueKey(_step), lab: _lab, isPlace: true, step: _step),
    _Place.more => MoreScreen(lab: _lab, show: _show),
  };

  @override
  Widget build(BuildContext context) => PopScope(
    // The way back goes to the start screen first.
    canPop: _place == _Place.home,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) _go(_Place.home);
    },
    child: Scaffold(
      body: IndexedStack(
        index: _places.indexOf(_place),
        children: [
          for (final place in _places)
            if (_opened.contains(place))
              TickerMode(enabled: place == _place, child: _build(place))
            else
              const SizedBox.shrink(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _places.indexOf(_place),
        onDestinationSelected: (index) => _go(_places[index]),
        destinations: [
          for (final place in _places)
            NavigationDestination(
              icon: Icon(place.icon),
              selectedIcon: Icon(place.chosenIcon),
              label: place.words,
            ),
        ],
      ),
    ),
  );
}

/// The look of the menu, which belongs to the theme.
final navigationTheme = NavigationBarThemeData(
  height: 68,
  elevation: 0,
  backgroundColor: Palette.espresso,
  surfaceTintColor: Colors.transparent,
  indicatorColor: Palette.bark,
  iconTheme: WidgetStateProperty.resolveWith(
    (states) => IconThemeData(
      size: 25,
      color: states.contains(WidgetState.selected) ? Palette.gold : Palette.onDark,
    ),
  ),
  labelTextStyle: WidgetStateProperty.resolveWith(
    (states) => TextStyle(
      fontFamily: 'InstrumentSans',
      fontSize: 13,
      fontWeight: FontWeight.w600,
      color: states.contains(WidgetState.selected) ? Colors.white : Palette.onDark,
    ),
  ),
);
