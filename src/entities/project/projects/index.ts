export { projectsApi } from './api/projectsApi.ts';
export { useCurrentProject } from './model/hooks/useCurrentProject.ts';
export type {
  ProjectSettingsUpdate,
  ProjectShuffleMethod,
} from './model/hooks/useProjects.ts';
export { useProjects } from './model/hooks/useProjects.ts';
export { projectsActions, projectsReducer } from './model/slice.ts';
export { CreateProjectModal } from './ui/CreateProjectModal.tsx';
export { ProjectCard } from './ui/ProjectCard.tsx';
