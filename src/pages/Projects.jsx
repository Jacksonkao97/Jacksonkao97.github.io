import ProjectCard from "@/components/ProjectCard";
import { Button } from "@/components/ui/button";
import { projects } from "@/constants/projects";
import { useState } from "react";

const DEFAULT_SHOW = 3;

// eslint-disable-next-line react-refresh/only-export-components
export const loader = async () => {
  return null;
};

export default function Projects() {
  const [showAll, setShowAll] = useState(false);

  const visibleProjects = showAll ? projects : projects.slice(0, DEFAULT_SHOW);
  const hasMore = projects.length > DEFAULT_SHOW;

  return (
    <div className="container mx-auto bg-transparent px-4 py-6 sm:px-0 md:py-24">
      <h1 className="font-display text-foreground mb-2 text-lg font-normal md:text-3xl">
        All Projects
      </h1>
      <p className="text-muted-foreground mb-12 max-w-3xl text-xs md:text-base">
        Here are some of the projects I've worked on. Each project showcases my
        skills and experience in web and mobile development, design, and
        problem-solving.
      </p>

      {projects.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center justify-center border border-dashed py-24 font-mono text-sm">
          No projects yet — check back soon.
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-12 md:gap-16">
            {visibleProjects.map((project, index) => (
              <ProjectCard key={index} index={index + 1} project={project} />
            ))}
          </div>

          {hasMore && (
            <div className="mt-12 flex w-full justify-center">
              <Button
                variant="outline"
                className="w-max rounded-none"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll
                  ? "Show Less"
                  : `Show More (${projects.length - DEFAULT_SHOW} more)`}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
