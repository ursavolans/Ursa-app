// List of spheres: icon, name, the words of the owner about it (or up to two active projects) and
// "···" with the menu of the sphere. Look: styles/spheres-skin.css.
import { type CSSProperties, useState } from "react";
import { Icon } from "~/components/icons/icon";
import { useKeptScroll } from "~/components/shell/use-kept";
import { SphereMark } from "~/components/spheres/sphere-mark";
import { SphereMenu } from "~/components/spheres/sphere-menu";
import { useSphereRemoval } from "~/components/spheres/use-sphere-removal";
import { toast } from "~/components/ui/toast";
import type { ProjectRow, Row } from "~/data/collections";
import { OFFLINE_TEXT, useCloud, useRecords } from "~/data/use-data";
import { liveSpheres, movedOrder, sphereContextLine } from "~/lib/spheres";

export function SphereList({
  spheres,
  projects,
  onOpen,
  onEdit,
  onNew,
}: {
  spheres: Row<"spheres">[];
  projects: ProjectRow[];
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onNew: () => void;
}) {
  const list = liveSpheres(spheres);
  const { save } = useRecords("spheres");
  const cloud = useCloud(["spheres"]);
  const removeSphere = useSphereRemoval();
  const [menuId, setMenuId] = useState<string | null>(null);
  const place = useKeptScroll();
  const at = list.findIndex((s) => s.id === menuId);
  const menu = list[at] ?? null;

  const move = (id: string, delta: -1 | 1) => {
    if (!cloud.ok) return void toast(OFFLINE_TEXT);
    for (const row of movedOrder(spheres, id, delta)) save(row);
  };

  return (
    <div ref={place} data-slot="slist">
      <div data-slot="slist-meta">
        <span>
          {list.length} active {list.length === 1 ? "sphere" : "spheres"}
        </span>
        <span>Personal context</span>
      </div>
      {list.map((sp) => {
        const context = sphereContextLine(sp, projects);
        return (
          <div
            key={sp.id}
            data-sphere-card
            data-id={sp.id}
            style={{ "--c": sp.color } as CSSProperties}
          >
            <button type="button" data-slot="sphere-open" onClick={() => onOpen(sp.id)}>
              <SphereMark icon={sp.icon} color={sp.color} />
              <span data-slot="sphere-mid">
                <b>{sp.title || "Untitled"}</b>
                {context ? <small data-slot="sphere-context">{context}</small> : null}
              </span>
            </button>
            <button
              type="button"
              data-slot="sphere-more"
              aria-label={`Actions for ${sp.title || "sphere"}`}
              aria-haspopup="dialog"
              onClick={() => setMenuId(sp.id)}
            >
              <Icon name="moreThin" size={18} stroke={0.6} />
            </button>
          </div>
        );
      })}
      <button type="button" data-slot="sphere-new" onClick={onNew}>
        + New sphere
      </button>
      <SphereMenu
        sphere={menu}
        onClose={() => setMenuId(null)}
        onEdit={() => menu && onEdit(menu.id)}
        onMove={(delta) => menu && move(menu.id, delta)}
        canUp={at > 0}
        canDown={at >= 0 && at < list.length - 1}
        onRemove={() => menu && removeSphere(menu)}
      />
    </div>
  );
}
