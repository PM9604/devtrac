import toast from 'react-hot-toast'
import { useState } from 'react'
import { Plus, FolderGit2, Pencil, Trash2, ArrowUpRight, Check } from 'lucide-react'
import { useSpace } from '../context/Workspace'
import { api, action } from '../services/api'
import { Heading, Empty, Card, Dialog, Confirm } from '../components/common/UI'
import { when } from '../utils/format'
import { Diagram } from './Auth'
export default function Projects() {
  const { projects, projectId, switchTo, edit } = useSpace()
  const [form, open] = useState(),
    [deleting, remove] = useState(),
    [busy, set] = useState(false)
  async function save(e) {
    e.preventDefault()
    set(true)
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (
      projects.some(
        (p) => p._id !== form._id && p.name.toLowerCase() === body.name.trim().toLowerCase()
      )
    ) {
      toast.error('That project name is already used.')
      set(false)
      return
    }
    const result = form._id
      ? await edit('', 'patch', body, form)
      : await action(() => api('/projects', 'post', body), 'Project created')
    if (result) {
      open(null)
      if (!form._id) switchTo(result._id)
    }
    set(false)
  }
  const create = (
    <button className="primary" onClick={() => open({})}>
      <Plus />
      Create project
    </button>
  )
  return (
    <>
      <Heading title="Projects" sub="Each project has its own dependency map, incidents and history.">
        {projects.length > 0 && create}
      </Heading>
      {projects.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Card key={p._id} className="projectCard">
              <div className="flex gap-2 items-center">
                <FolderGit2 className="accent" />
                <h2>{p.name}</h2>
                {projectId === p._id && (
                  <span className="pill">
                    <Check />
                    Selected
                  </span>
                )}
              </div>
              <p>{p.description || 'No description'}</p>
              <small>Updated {when(p.updatedAt)}</small>
              <div className="flex gap-2">
                <button onClick={() => switchTo(p._id)}>
                  Open project
                  <ArrowUpRight />
                </button>
                <button className="icon ml-auto" aria-label={'Edit ' + p.name} onClick={() => open(p)}>
                  <Pencil />
                </button>
                <button className="icon" aria-label={'Delete ' + p.name} onClick={() => remove(p)}>
                  <Trash2 />
                </button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="welcome">
          <Diagram />
          <Empty
            title="Create your first project"
            detail="Group the services that work together. You can add dependencies and explore the impact of a change once your project is ready."
            action={create}
          />
        </Card>
      )}
      {form && (
        <Dialog title={form._id ? 'Edit project' : 'Create project'} close={() => open()}>
          <form className="stack" onSubmit={save}>
            <label>
              Project name
              <input
                name="name"
                defaultValue={form.name}
                placeholder="Project name"
                maxLength="100"
                pattern=".*\S.*"
                required
              />
            </label>
            <label>
              Description
              <textarea name="description" maxLength="1200" defaultValue={form.description} />
            </label>
            <button className="primary" disabled={busy}>
              {form._id ? 'Save changes' : 'Create project'}
            </button>
          </form>
        </Dialog>
      )}
      {deleting && (
        <Confirm
          title={'Delete ' + deleting.name + '?'}
          detail="This permanently removes all services, dependencies, incidents including active incidents, history and notifications in this project."
          close={() => remove()}
          label="Delete project"
          onConfirm={async () => {
            await edit('', 'delete', {}, deleting)
          }}
        />
      )}
    </>
  )
}
