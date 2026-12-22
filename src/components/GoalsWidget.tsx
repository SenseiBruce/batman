import React, { useState } from 'react';
import { Goal } from '../types';
import { AnimatedNumber, AnimatedProgressBar } from './AnimatedNumber';
import { HapticService } from '../services/hapticService';
import { useCurrency } from '../contexts/CurrencyContext';
import { formatGoalsSummary } from '../utils/goalsSummary';
import { applySavings, goalProgress, parseGoalTarget } from '../utils/goalSavings';
import { describeGoalPlan, parseGoalDeadline, planGoal } from '../utils/goalPlan';
import { localDay } from '../utils/localDate';

interface GoalsWidgetProps {
  goals: Goal[];
  onAddGoal: (goal: Goal) => void;
  onUpdateGoal: (goal: Goal) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsWidget: React.FC<GoalsWidgetProps> = ({
  goals,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const { currencySymbol, formatAmount } = useCurrency();
  const [isAdding, setIsAdding] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [copied, setCopied] = useState(false);
  const [addError, setAddError] = useState('');
  const [newGoalDeadline, setNewGoalDeadline] = useState('');
  // The goal whose target date is being changed, and the date typed so far.
  const [editingDateFor, setEditingDateFor] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState('');
  const [dateError, setDateError] = useState('');
  const today = localDay(new Date());

  const handleAdd = () => {
    const name = newGoalName.trim();
    const target = parseGoalTarget(newGoalTarget);
    if (!name) {
      setAddError('Give the goal a name.');
      return;
    }
    if (target === null) {
      setAddError('Enter a target amount above 0.');
      return;
    }
    const deadline = newGoalDeadline ? parseGoalDeadline(newGoalDeadline) : null;
    if (newGoalDeadline && deadline === null) {
      setAddError('Pick a target date from today on, or leave it empty.');
      return;
    }
    setAddError('');

    const goal: Goal = {
      id: `goal-${Date.now()}`,
      name,
      targetAmount: target,
      savedAmount: 0,
      icon: '🎯',
      color: 'bg-blue-500',
      isCompleted: false,
      createdAt: new Date().toISOString(),
      ...(deadline ? { deadline } : {}),
    };

    onAddGoal(goal);
    setNewGoalName('');
    setNewGoalTarget('');
    setNewGoalDeadline('');
    setIsAdding(false);
    HapticService.success();
  };

  const handleAddSavings = (goal: Goal) => {
    const text = prompt(`Add savings to ${goal.name} (use a minus sign to take money out):`);
    if (text === null || text.trim() === '') return;
    const result = applySavings(goal, text);
    if (!result) {
      alert('Enter an amount, like 500, or -500 to take money out.');
      return;
    }
    onUpdateGoal(result.goal);
    if (result.justCompleted) {
      HapticService.success();
      alert(`🎉 Goal '${goal.name}' Completed!`);
    } else {
      HapticService.medium();
    }
  };

  const startDateEdit = (goal: Goal) => {
    setEditingDateFor(goal.id);
    setDateDraft(goal.deadline ?? '');
    setDateError('');
    HapticService.light();
  };

  const saveDeadline = (goal: Goal, clear = false) => {
    if (clear || dateDraft === '') {
      const { deadline: _old, ...rest } = goal;
      onUpdateGoal(rest);
    } else {
      const deadline = parseGoalDeadline(dateDraft);
      if (deadline === null) {
        setDateError('Pick a date from today on.');
        return;
      }
      onUpdateGoal({ ...goal, deadline });
    }
    setEditingDateFor(null);
    setDateError('');
    HapticService.medium();
  };

  const handleDelete = (goal: Goal) => {
    if (!window.confirm(`Delete the goal "${goal.name}"? This only removes it from Jarvis.`)) {
      return;
    }
    onDeleteGoal(goal.id);
    HapticService.medium();
  };

  return (
    <div className="mb-6">
      <div className="flex justify-between items-center mb-3 px-1">
        <h3 className="text-lg font-semibold text-white">Savings Goals</h3>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              const text = formatGoalsSummary(goals, formatAmount);
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
                HapticService.light();
              } catch {
                HapticService.light();
              }
            }}
            className="text-gray-400 text-sm font-medium"
          >
            {copied ? 'Copied' : 'Copy summary'}
          </button>
          <button
            onClick={() => {
              setIsAdding(!isAdding);
              setAddError('');
              HapticService.light();
            }}
            className="text-blue-400 text-sm font-medium"
          >
            {isAdding ? 'Cancel' : '+ Add Goal'}
          </button>
        </div>
      </div>

      {isAdding && (
        <div className="bg-gray-800 rounded-xl p-4 mb-4 border border-gray-700 animate-in fade-in slide-in-from-top-2">
          <input
            type="text"
            placeholder="Goal Name (e.g. New Phone)"
            className="w-full bg-gray-700 text-white rounded-lg p-3 mb-3 outline-none focus:ring-2 focus:ring-blue-500"
            value={newGoalName}
            onChange={(e) => setNewGoalName(e.target.value)}
          />
          <input
            type="number"
            placeholder={`Target Amount (${currencySymbol})`}
            className="w-full bg-gray-700 text-white rounded-lg p-3 mb-3 outline-none focus:ring-2 focus:ring-blue-500"
            value={newGoalTarget}
            onChange={(e) => setNewGoalTarget(e.target.value)}
          />
          <label className="block text-xs text-gray-400 mb-1" htmlFor="new-goal-deadline">
            Target date (optional)
          </label>
          <input
            id="new-goal-deadline"
            type="date"
            min={today}
            className="w-full bg-gray-700 text-white rounded-lg p-3 mb-3 outline-none focus:ring-2 focus:ring-blue-500"
            value={newGoalDeadline}
            onChange={(e) => setNewGoalDeadline(e.target.value)}
          />
          {addError && (
            <p role="alert" className="text-red-400 text-sm mb-3">
              {addError}
            </p>
          )}
          <button
            onClick={handleAdd}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg transition-colors"
          >
            Create Goal
          </button>
        </div>
      )}

      <div className="space-y-3">
        {goals.length === 0 && !isAdding ? (
          <div className="text-center py-8 bg-gray-800/50 rounded-xl border border-gray-700/50 border-dashed">
            <p className="text-gray-400 text-sm">No goals set yet.</p>
            <button onClick={() => setIsAdding(true)} className="mt-2 text-blue-400 text-sm">
              Create your first goal
            </button>
          </div>
        ) : (
          goals.map((goal) => (
            <div
              key={goal.id}
              className="bg-gray-800 rounded-xl p-4 border border-gray-700 relative overflow-hidden"
              onClick={() => handleAddSavings(goal)}
            >
              <div className="flex justify-between items-start mb-2 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-xl">
                    {goal.isCompleted ? '🏆' : goal.icon}
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">{goal.name}</h4>
                    <p className="text-xs text-gray-400">
                      <AnimatedNumber value={goal.savedAmount} prefix={currencySymbol} /> /{' '}
                      {formatAmount(goal.targetAmount)}
                    </p>
                  </div>
                </div>
                <div className="text-right flex items-start gap-2">
                  <p className="text-sm font-bold text-white">
                    <AnimatedNumber value={goalProgress(goal)} decimals={0} suffix="%" />
                  </p>
                  <button
                    type="button"
                    aria-label={`Delete goal ${goal.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(goal);
                    }}
                    className="text-gray-500 hover:text-red-400 text-sm leading-none px-1"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <AnimatedProgressBar
                percentage={goalProgress(goal)}
                color={goal.isCompleted ? 'bg-green-500' : 'bg-blue-500'}
              />

              {!goal.isCompleted && (
                <div className="mt-2 relative z-10" onClick={(e) => e.stopPropagation()}>
                  {describeGoalPlan(planGoal(goal), formatAmount).map((line) => (
                    <p key={line} className="text-xs text-gray-400">
                      {line}
                    </p>
                  ))}
                  {editingDateFor === goal.id ? (
                    <div className="mt-2">
                      <div className="flex gap-2">
                        <input
                          type="date"
                          min={today}
                          aria-label={`Target date for ${goal.name}`}
                          value={dateDraft}
                          onChange={(e) => setDateDraft(e.target.value)}
                          className="flex-1 min-w-0 bg-gray-700 text-white text-sm rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => saveDeadline(goal)}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg"
                        >
                          Save date
                        </button>
                        {goal.deadline && (
                          <button
                            type="button"
                            onClick={() => saveDeadline(goal, true)}
                            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded-lg"
                          >
                            Remove date
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingDateFor(null)}
                          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded-lg"
                        >
                          Cancel
                        </button>
                      </div>
                      {dateError && (
                        <p role="alert" className="text-red-400 text-xs mt-1">
                          {dateError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startDateEdit(goal)}
                      aria-label={`${goal.deadline ? 'Change' : 'Set'} target date for ${goal.name}`}
                      className="mt-1 text-blue-400 text-xs font-medium"
                    >
                      {goal.deadline ? 'Change date' : 'Set target date'}
                    </button>
                  )}
                </div>
              )}

              {goal.isCompleted && (
                <div className="absolute bottom-0 right-0 p-1 bg-green-500/20 rounded-tl-xl border-t border-l border-green-500/30">
                  <span className="text-[10px] font-bold text-green-400 px-1">COMPLETED</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
