import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { courseFields, courseValues } from '../components/courseForm';
import { DataTable, type Column } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { Button, EmptyState, FilterBar, FilterSelect, IconButton, PageHeader, SearchInput } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { semesterOptions, useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { Course } from '../types';

export default function CoursesPage() {
  const isAdmin = useUser().role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['search', 'departmentId', 'semester', 'teacherId'] as const);
  const courses = useApi<Course[]>('/courses', list.params);
  const [editing, setEditing] = useState<Course | 'new' | null>(null);

  const remove = async (c: Course) => {
    const done = await feedback.confirm({
      title: 'Delete course', message: <>Delete <strong>{c.code} {c.name}</strong>? Courses with enrolments or academic records cannot be deleted.</>,
      confirmLabel: 'Delete course', danger: true, action: () => api.delete(`/courses/${c.id}`), success: `${c.code} was deleted`,
    });
    if (done) courses.reload();
  };

  const columns: Column<Course>[] = [
    { header: 'Course', cell: (c) => <><Link to={`/courses/${c.id}`} className="hover:text-brand-700 font-medium hover:underline">{c.name}</Link><p className="text-ink-2 text-[13px]">{c.code}</p></> },
    { header: 'Department', cell: (c) => c.department.name },
    { header: 'Semester', align: 'right', cell: (c) => c.semester },
    { header: 'Credit hours', align: 'right', cell: (c) => c.creditHours },
    { header: 'Teachers', cell: (c) => c.teachers.map((t) => t.fullName).join(', ') || <span className="text-ink-2">Not assigned</span> },
    { header: 'Students', align: 'right', cell: (c) => c.students },
  ];
  if (isAdmin) {
    columns.push({
      header: 'Actions', hideHeader: true, align: 'right',
      cell: (c) => (
        <div className="flex justify-end">
          <IconButton label={`Edit ${c.name}`} icon={Pencil} onClick={() => setEditing(c)} disabled={lookups.loading} />
          <IconButton label={`Delete ${c.name}`} icon={Trash2} danger onClick={() => remove(c)} />
        </div>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Courses' : 'My courses'}
        description={isAdmin ? 'Courses by department and semester, with their teachers and students.' : 'Your courses this semester.'}
        actions={isAdmin && <Button icon={Plus} onClick={() => setEditing('new')} disabled={lookups.loading}>Add course</Button>}
      />
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <SearchInput value={list.filters.search} onChange={(v) => list.set('search', v)} placeholder="Search code or name" />
        {isAdmin && (
          <>
            <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={list.filters.departmentId} onChange={(v) => list.set('departmentId', v)} />
            <FilterSelect label="Semester" all="All semesters" options={semesterOptions()} value={list.filters.semester} onChange={(v) => list.set('semester', v)} />
            <FilterSelect label="Teacher" all="All teachers" options={lookups.teacherOptions} value={list.filters.teacherId} onChange={(v) => list.set('teacherId', v)} />
          </>
        )}
      </FilterBar>
      <DataTable
        label="Courses" {...courses} rows={courses.data} columns={columns} rowKey={(c) => c.id} onRetry={courses.reload} onPage={list.setPage}
        empty={<EmptyState icon={BookOpen} title={list.active ? 'No courses match' : 'No courses yet'} message={list.active ? 'Try a different search or clear the filters.' : isAdmin ? 'Add the first course to get started.' : 'Courses appear here once the administration assigns them.'} />}
      />
      {editing && (
        <FormModal
          title={editing === 'new' ? 'Add course' : `Edit ${editing.code}`} fields={courseFields(lookups)} initial={courseValues(editing === 'new' ? undefined : editing)}
          submitLabel={editing === 'new' ? 'Add course' : 'Save changes'} onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            if (editing === 'new') await api.post('/courses', values);
            else await api.patch(`/courses/${editing.id}`, values);
            feedback.success('Course saved');
            courses.reload();
          }}
        />
      )}
    </>
  );
}
