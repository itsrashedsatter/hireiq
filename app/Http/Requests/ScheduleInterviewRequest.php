<?php

namespace App\Http\Requests;

use App\Models\Interview;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ScheduleInterviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->hasRole('recruiter', 'hr_manager', 'admin');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'application_id' => ['required', 'integer', 'exists:applications,id'],
            'round_name' => ['required', 'string', 'max:120'],
            'interview_date' => ['required', 'date', 'after_or_equal:today'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'mode' => ['required', Rule::in(Interview::MODES)],
            'location_or_link' => ['required', 'string', 'max:255'],
            'panel_members' => ['required', 'array', 'min:1'],
            'panel_members.*' => ['integer', 'distinct', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'panel_members.required' => 'Please select at least one panel member.',
            'panel_members.min' => 'Please select at least one panel member.',
            'end_time.after' => 'End time must be after start time.',
            'interview_date.after_or_equal' => 'Interview date cannot be in the past.',
        ];
    }
}
