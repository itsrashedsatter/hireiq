@extends('layouts.app')

@section('title', 'Sign In')

@section('content')
<div class="panel" style="max-width: 480px; margin: 40px auto;">
    <h1 style="margin-top:0;">Sign in to HireIQ</h1>
    <p class="subtitle" style="margin-bottom: 18px;">Access Applicant Pipeline (F8) &amp; Interview Scheduling (F9).</p>

    <form method="POST" action="{{ route('login.submit') }}">
        @csrf
        <label class="field-label">
            Email Address
            <input type="email" id="emailInput" name="email" value="{{ old('email') }}" required autofocus>
        </label>

        <label class="field-label">
            Password
            <input type="password" id="passwordInput" name="password" required>
        </label>

        <button type="submit" class="btn" style="width:100%; margin-top:6px;">Sign In</button>
    </form>

    <div style="margin-top:20px; padding-top:16px; border-top:1px solid #e2e8f0;">
        <div style="font-size:0.84rem; font-weight:600; color:#475569; margin-bottom:8px;">
            Demo Accounts (Password: <code>Password123!</code>):
        </div>
        <div class="actions-row">
            <button type="button" class="btn btn-sm btn-outline" onclick="fillDemo('recruiter@hireiq.test')">
                Fill Recruiter (Mehrab)
            </button>
            <button type="button" class="btn btn-sm btn-outline" onclick="fillDemo('hr@hireiq.test')">
                Fill HR Manager
            </button>
        </div>
    </div>
</div>

<script>
    function fillDemo(email) {
        document.getElementById('emailInput').value = email;
        document.getElementById('passwordInput').value = 'Password123!';
    }
</script>
@endsection
