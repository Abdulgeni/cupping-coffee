import 'dart:async';

import 'package:flutter/material.dart';

import '../app.dart';
import '../core/account.dart';
import '../theme.dart';
import '../widgets/brand.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _isBusy = false;
  bool _isSlow = false;
  bool _isHidden = true;
  String? _problem;

  /// Null when this server has no Google login.
  String? _googleId;

  Account get _account => AppScope.of(context).account;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _googleId = _account.files.read('login-options')?['googleClientId'] as String?;
    _askOptions();
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  /// This also wakes the server while the person is still typing.
  Future<void> _askOptions() async {
    final account = _account;
    final answer = await account.api.get('/v1/login-options');
    if (answer.data case final Map<String, dynamic> options when answer.ok) {
      account.files.write('login-options', options);
      if (mounted) setState(() => _googleId = options['googleClientId'] as String?);
    }
  }

  Future<void> _run(Future<String?> Function() signIn) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final slow = Timer(const Duration(seconds: 5), () {
      if (mounted) setState(() => _isSlow = true);
    });
    final problem = await signIn();
    slow.cancel();
    if (!mounted) return;
    setState(() {
      _isBusy = _isSlow = false;
      _problem = problem;
    });
  }

  void _submit() {
    if (_isBusy) return;
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      return setState(() => _problem = 'Fill in your email and your password.');
    }
    _run(() => _account.signIn(_email.text, _password.text));
  }

  @override
  Widget build(BuildContext context) {
    final notice = _isSlow
        ? const Notice('The server is waking up. This can take a minute.')
        : _problem != null
        ? Notice(_problem!, isProblem: true)
        : _account.hasExpired
        ? const Notice('You were signed out. Sign in again: your sheets are still on this phone.')
        : null;
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: (MediaQuery.sizeOf(context).height * 0.4).clamp(220, 420),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  const Photo('session', focus: Alignment(0, 0.2)),
                  const Positioned(left: 0, right: 0, bottom: -1, height: 60, child: GoldCurve()),
                  SafeArea(
                    child: Align(
                      alignment: Alignment.topLeft,
                      child: Container(
                        margin: const EdgeInsets.all(gap),
                        padding: const EdgeInsets.fromLTRB(8, 6, 16, 6),
                        decoration: const ShapeDecoration(
                          color: Color(0xb81b100a),
                          shape: StadiumBorder(),
                        ),
                        child: const FittedBox(fit: BoxFit.scaleDown, child: Brand()),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            SafeArea(
              top: false,
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 480),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(gap, 4, gap, 32),
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Semantics(header: true, child: Text('Sign in', style: title(40))),
                          const SizedBox(height: 20),
                          _Label(
                            'Email',
                            child: TextField(
                              controller: _email,
                              keyboardType: TextInputType.emailAddress,
                              textInputAction: TextInputAction.next,
                              autocorrect: false,
                              autofillHints: const [AutofillHints.username, AutofillHints.email],
                            ),
                          ),
                          const SizedBox(height: 16),
                          _Label(
                            'Password',
                            child: TextField(
                              controller: _password,
                              obscureText: _isHidden,
                              textInputAction: TextInputAction.done,
                              autofillHints: const [AutofillHints.password],
                              onSubmitted: (_) => _submit(),
                              decoration: InputDecoration(
                                suffixIcon: IconButton(
                                  tooltip: _isHidden ? 'Show the password' : 'Hide the password',
                                  icon: Icon(
                                    _isHidden
                                        ? Icons.visibility_outlined
                                        : Icons.visibility_off_outlined,
                                  ),
                                  onPressed: () => setState(() => _isHidden = !_isHidden),
                                ),
                              ),
                            ),
                          ),
                          if (notice != null) ...[const SizedBox(height: 16), notice],
                          const SizedBox(height: 20),
                          GoldButton(
                            _isBusy ? 'Signing in\u2026' : 'Sign in',
                            onPressed: _isBusy ? null : _submit,
                          ),
                          if (_googleId case final id?) ...[
                            const SizedBox(height: 12),
                            OutlineButton(
                              'Continue with Google',
                              onPressed: _isBusy
                                  ? null
                                  : () => _run(() => _account.signInWithGoogle(id)),
                            ),
                          ],
                          const SizedBox(height: 16),
                          const Text(
                            'New here? Ask your lab admin for an invite link.',
                            style: quiet,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text, {required this.child});

  final String text;
  final Widget child;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(text, style: bold),
        const SizedBox(height: 6),
        child,
      ],
    ),
  );
}
