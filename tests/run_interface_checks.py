"""Offline status and editor regression suite."""
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[1]
checks=['layer_shortcuts','layer_preview','tab_shortcuts','pair_navigation','sharing_pairing_ui','blended_templates','template_edges','adaptive_templates','contain_fit','cover_margins','layout_previews','paper_preview','layout_scroll','continuous_choices','effect_browser','effect_exit','toolbar_interactions','drawer_memory_templates','template_reset_loading','edit_history','tone_preview','detection_controls','hidden_dock_rotation','editor_routes','photo_async','toolbar_visible_area','desktop_queue','drawer_coat_density','image_export','capture','models','service_capabilities','failure_guidance','job_notifications','print_progress','print_process','detected_paper',
        'browser_settings','host_queue','dock_layout','ui_parity',
        'editor_isolation','selection_position','crop_frame_drag','gallery_import','photo_remove_corner']
failed=[]
for name in checks:
    print('Checking '+name,flush=True)
    try:
        subprocess.run([sys.executable,str(root/'tests'/('check_'+name+'.py'))],cwd=root,check=True,timeout=180)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired):
        failed.append(name)
if failed:
    raise SystemExit('Failed: '+', '.join(failed))
print('PASS: interface regression; no physical printing')
